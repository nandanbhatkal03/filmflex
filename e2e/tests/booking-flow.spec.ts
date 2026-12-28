/*
 * The whole booking flow in a real browser: register -> login -> movie -> showtime -> seats ->
 * checkout -> Stripe's hosted Checkout page (test card) -> webhook -> confirmation, while a
 * second customer's browser watches the seat map live, then cancel with a full refund.
 *
 * Needs, all running: the backend (RATE_LIMIT=false npm run dev, since each run registers
 * two users), the frontend (npm run dev) and `stripe listen` (see the README). It creates
 * real test-mode payments and refunds in your Stripe sandbox, so it is not run in CI.
 */
import { test, expect, type Frame, type Locator, type Page } from '@playwright/test';
import { API, APP, getJson } from './helpers';

interface Show {
  _id: string;
  time: string;
  price: number;
  availableSeats: number;
  movieId: { _id: string; title: string };
  theaterId: { name: string };
}

const seat = (id: string) => `button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`;

/** Resolves once every listed seat's label ends with the given status (the seat map is live). */
const seatsBecome = (page: Page, ids: string[], status: string) =>
  page.waitForFunction(
    ({ ids, status }) =>
      ids.every((id) =>
        document.querySelector(`button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`)?.getAttribute('aria-label')?.endsWith(status),
      ),
    { ids, status },
    { timeout: 8_000 },
  );

/** An enabled button whose text contains `text`. */
const button = (page: Page, text: string) => page.locator('button:not([disabled])', { hasText: text }).first();

test('book, pay on Stripe, watch it live, cancel with a full refund', async ({ page, browser }) => {
  const jsErrors: string[] = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && jsErrors.push(m.text()));
  page.on('dialog', (d) => d.accept()); // the cancel confirmation

  const email = `e2e_${Date.now()}@example.com`;

  // ---- 1. Register through the UI
  await page.goto(`${APP}/register`, { waitUntil: 'networkidle' });
  const inputs = page.locator('form input');
  await inputs.nth(0).fill('E2E Tester');
  await inputs.nth(1).fill(email);
  await inputs.nth(2).fill('secret123');
  await inputs.nth(3).fill('secret123');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/register'), { timeout: 15_000 });

  await test.step('registration leads to the login page', async () => {
    // Registration may land on the home page or the login page.
    if (!page.url().includes('/login')) return;
    await page.waitForLoadState('networkidle');
    const emailInput = page.locator('form input[type=email], form input:not([type=password])').first();
    const passwordInput = page.locator('form input[type=password]').first();
    // A form that re-renders on mount can drop early keystrokes: fill, then check.
    for (let attempt = 0; attempt < 3; attempt++) {
      await emailInput.fill(email);
      await passwordInput.fill('secret123');
      if ((await emailInput.inputValue()) === email && (await passwordInput.inputValue()) === 'secret123') break;
      await page.waitForTimeout(500);
    }
    await page.locator('form button[type=submit]').click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
  });

  await test.step('register and reach the home page with movies', async () => {
    await expect(page.locator('a[href^="/movies/"]').first()).toBeVisible({ timeout: 15_000 });
  });

  // ---- 2. Pick a movie that has a show tomorrow evening, via its details page
  const tomorrow = new Date(Date.now() + 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10); // India time
  let show!: Show;
  await test.step('API lists shows for tomorrow', async () => {
    const shows = await getJson<Show[]>(`/showtimes?date=${tomorrow}`);
    show = shows.find((s) => /PM$/.test(s.time) && s.availableSeats > 10) || shows[0];
    expect(show, `a show on ${tomorrow}`).toBeTruthy();
    test.info().annotations.push({ type: 'show', description: `${show.movieId.title} at ${show.theaterId.name}, ${show.time}` });
  });

  await test.step('movie details -> showtime -> seat map', async () => {
    await page.goto(`${APP}/movies/${show.movieId._id}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(show.movieId.title).first()).toBeVisible();
    // Date buttons show the day number; pick tomorrow's, then the time at the right theater.
    const day = String(Number(tomorrow.slice(8)));
    await page.evaluate((d) => {
      const btn = [...document.querySelectorAll('button')].find(
        (b) => b.innerText.split('\n').map((x) => x.trim()).includes(d) && b.innerText.length < 20,
      );
      btn?.click();
    }, day);
    await page.waitForTimeout(300);
    await page.evaluate(({ theater, time }) => {
      const h4 = [...document.querySelectorAll('h4')].find((h) => h.textContent === theater);
      const btn = [...(h4?.parentElement?.querySelectorAll('button') ?? [])].find((b) => b.innerText.startsWith(time));
      btn?.click();
    }, { theater: show.theaterId.name, time: show.time });
    await button(page, 'Continue to Seat Selection').click();
    await expect(page.locator('button[aria-label$=", available"]').first()).toBeVisible({ timeout: 15_000 });
    expect(page.url()).toContain(`showtimeId=${show._id}`);
  });

  // ---- 3. A different customer, in a separate browser context (own cookies), watches the same seats
  const watcherLogin = { email: `watch_${Date.now()}@example.com`, password: 'secret123' };
  await fetch(`${API}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Watcher', ...watcherLogin }) });
  const watcherContext = await browser.newContext();
  const watcher = await watcherContext.newPage();
  await watcher.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
  // Log in from inside the watcher's context so the browser stores its HttpOnly session cookie.
  await watcher.evaluate(async ({ apiUrl, creds }) => {
    const res = await fetch(`${apiUrl}/users/login`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creds) });
    const { csrfToken: _csrf, ...user } = await res.json();
    localStorage.setItem('user', JSON.stringify(user));
  }, { apiUrl: API, creds: watcherLogin });
  await watcher.goto(page.url(), { waitUntil: 'networkidle' });
  await expect(watcher.locator('button[aria-label$=", available"]').first()).toBeVisible();

  // ---- 4. Select two seats and continue
  const seatIds = await page.$$eval('button[aria-label$=", available"]', (bs) =>
    bs.slice(-12, -10).map((b) => (b.getAttribute('aria-label') || '').replace(/^Row (\w+) seat (\d+),.*$/, '$1$2')),
  );
  for (const id of seatIds) await page.locator(seat(id)).click();
  await button(page, 'Continue to Payment').click();
  await page.waitForURL((u) => u.pathname.endsWith('/checkout'), { timeout: 15_000 });

  await test.step(`second tab sees the seats held live (Socket.IO): ${seatIds.join(', ')}`, async () => {
    await seatsBecome(watcher, seatIds, 'locked');
  });

  // ---- 5. Checkout: details, then Stripe
  await test.step('checkout prefills the customer details from the profile', async () => {
    // Wait for the prefill before typing, or it can land mid-typing and the values run together.
    await expect(page.locator('#email')).toHaveValue(email, { timeout: 15_000 });
  });
  for (const [sel, val] of [['#name', 'E2E Tester'], ['#email', email], ['#phone', '9876543210']]) {
    if (!(await page.locator(sel).inputValue())) await page.locator(sel).fill(val);
  }

  const expected = Math.round(show.price * 2 * 1.05);
  await test.step('checkout total = 2 seats + 5% fee, from the server', async () => {
    const pay = page.getByText(/Pay ₹[\d,]+ with Stripe/).first();
    await expect(pay).toBeVisible({ timeout: 15_000 });
    const amount = Number((await pay.innerText()).match(/₹([\d,]+)/)?.[1].replace(/,/g, ''));
    expect(amount).toBe(expected);
  });

  await test.step('redirected to Stripe Checkout', async () => {
    await button(page, 'with Stripe').click();
    await page.waitForURL((u) => u.host === 'checkout.stripe.com', { timeout: 30_000 });
  });

  // ---- 6. Pay on Stripe's hosted page with the test card
  await test.step('Stripe shows the same INR amount', async () => {
    await page.waitForFunction(() => /₹\s?[\d,]+/.test(document.body.innerText), null, { timeout: 30_000 });
    const onStripe = await page.evaluate(() => document.body.innerText.match(/₹\s?[\d,]+(\.\d\d)?/)?.[0] ?? '');
    expect(onStripe.replace(/[^\d.]/g, ''), onStripe).toMatch(new RegExp(`^${expected}(\\.00)?$`));
  });

  // Card fields may sit in the page or in Stripe's embedded frames: find them by id or autocomplete.
  const findField = async (selectors: string[]): Promise<Locator | null> => {
    for (let i = 0; i < 40; i++) {
      for (const frame of page.frames()) {
        for (const sel of selectors) {
          const field = frame.locator(sel).first();
          if (await field.isVisible().catch(() => false)) return field;
        }
      }
      await page.waitForTimeout(500);
    }
    return null;
  };
  const card: [string[], string][] = [
    [['#cardNumber', 'input[autocomplete="cc-number"]', 'input[name="cardnumber"]', 'input[name="number"]'], '4242424242424242'],
    [['#cardExpiry', 'input[autocomplete="cc-exp"]', 'input[name="exp-date"]', 'input[name="expiry"]'], '1234'],
    [['#cardCvc', 'input[autocomplete="cc-csc"]', 'input[name="cvc"]'], '123'],
    [['#billingName', 'input[autocomplete="cc-name"]', 'input[name="billingName"]'], 'E2E Tester'],
  ];
  for (const [selectors, value] of card) {
    const field = await findField(selectors);
    if (!field) throw new Error(`Stripe field not found: ${selectors[0]}`);
    await field.click();
    await field.pressSequentially(value, { delay: 20 });
  }
  const postal = await findField(['#billingPostalCode', 'input[autocomplete="postal-code"]']);
  if (postal) await postal.pressSequentially('581301');
  // Stripe's Pay button: find it by its label in the page or a frame (not the wallet buttons).
  const clickPay = async (frame: Frame) =>
    frame
      .evaluate(() => {
        const b = [...document.querySelectorAll<HTMLButtonElement>('button')]
          .filter((x) => x.innerText.trim() === 'Pay' && x.offsetParent && !/apple|google|link/i.test(x.className + x.getAttribute('aria-label')))
          .pop();
        b?.click();
        return Boolean(b);
      })
      .catch(() => false);
  let paid = false;
  for (const frame of page.frames()) if (!paid) paid = await clickPay(frame);
  if (!paid) throw new Error('Stripe Pay button not found');

  // ---- 7. Back on FilmFlex: the return page waits for the webhook, then shows the ticket
  const appHost = new URL(APP).host;
  await test.step('Stripe returns to the booking return page', async () => {
    await page.waitForURL((u) => u.host === appHost, { timeout: 60_000 });
    expect(page.url()).toContain('/booking/return');
  });

  let code = '';
  await test.step('webhook confirmed the booking; confirmation page shows the code', async () => {
    await page.waitForURL((u) => u.pathname.startsWith('/confirmation/'), { timeout: 45_000 });
    code = decodeURIComponent(page.url().split('/confirmation/')[1]);
    expect(code).toMatch(/^FLX-/);
    await expect(page.getByText(code).first()).toBeVisible({ timeout: 15_000 });
  });

  await test.step('second tab sees the seats booked live', async () => {
    await seatsBecome(watcher, seatIds, 'reserved');
  });

  // ---- 8. Profile: the booking is listed; cancel it for a full refund
  await test.step('cancel from the profile page', async () => {
    await page.goto(`${APP}/profile`, { waitUntil: 'networkidle' });
    await button(page, 'My Bookings').click();
    await expect(page.getByText(show.movieId.title).first()).toBeVisible({ timeout: 15_000 });
    await button(page, 'Cancel booking').click();
    await expect(page.getByText('Booking cancelled').first()).toBeVisible({ timeout: 20_000 });
  });

  await test.step('Stripe refund processed in full', async () => {
    // The refund status arrives by webhook (refund.created / refund.updated). Read the bookings
    // with the customer's own session cookie, from their page.
    await expect
      .poll(
        async () => {
          const mine = await page.evaluate(async (apiUrl) => (await fetch(`${apiUrl}/bookings`, { credentials: 'include' })).json(), API);
          const refund = (mine as { confirmationCode: string; refund?: { status: string; amount: number } }[]).find((b) => b.confirmationCode === code)?.refund;
          return refund && { status: refund.status, amount: refund.amount };
        },
        { timeout: 20_000, intervals: [1_000] },
      )
      .toEqual({ status: 'processed', amount: expected * 100 /* paise */ });
  });

  await test.step('seats free again in the second tab, live', async () => {
    await seatsBecome(watcher, seatIds, 'available');
  });

  await test.step('no JavaScript errors on FilmFlex pages', async () => {
    const relevant = jsErrors.filter((e) => !/favicon|stripe\.com|ERR_BLOCKED|Failed to load resource/.test(e));
    expect(relevant).toEqual([]);
  });

  await watcherContext.close();
});
