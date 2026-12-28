// End-to-end in a real (headless) Chrome: register -> login -> movie -> showtime -> seats ->
// checkout -> Stripe hosted page (test card) -> webhook -> confirmation -> live seat map in a
// second tab -> cancel with refund.
//
// Needs, all running: the backend (npm run dev, ideally with RATE_LIMIT=false, since each run
// registers two users), the frontend (npm run dev) and `stripe listen` (see the README).
//   cd e2e && npm install && npm test
// CHROME_PATH, APP_URL and API_URL override the defaults below. Screenshots go to e2e/shots/.
const puppeteer = require('puppeteer-core');
const path = require('path');

const APP = process.env.APP_URL || 'http://localhost:8080';
const API = process.env.API_URL || 'http://localhost:5000/api';
const CHROME =
  process.env.CHROME_PATH ||
  {
    win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  }[process.platform] ||
  '/usr/bin/google-chrome';
const SHOTS = path.join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });

const results = [];
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) throw new Error(`failed: ${name}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (p, opts = {}) => {
  const res = await fetch(API + p, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  return { status: res.status, body: await res.json().catch(() => null) };
};

async function clickText(page, selector, text, { timeout = 15000 } = {}) {
  const handle = await page.waitForFunction(
    (sel, t) => [...document.querySelectorAll(sel)].find((el) => el.textContent.includes(t) && !el.disabled),
    { timeout },
    selector,
    text
  );
  await handle.asElement().click();
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--window-size=1366,900'],
    defaultViewport: { width: 1366, height: 900 },
  });
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('dialog', (d) => d.accept()); // the cancel confirmation
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${n}.png`) });

  try {
    // ---- 1. Register through the UI
    const email = `e2e_${Date.now()}@example.com`;
    await page.goto(`${APP}/register`, { waitUntil: 'networkidle2' });
    const inputs = await page.$$('form input');
    await inputs[0].type('E2E Tester');
    await inputs[1].type(email);
    await inputs[2].type('secret123');
    await inputs[3].type('secret123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => !location.pathname.startsWith('/register'), { timeout: 15000 });
    // Registration may land on the home page or the login page.
    if (page.url().includes('/login')) {
      ok('registration leads to the login page', true);
      await page.waitForNetworkIdle({ idleTime: 500 });
      const fill = async (sel, value) => {
        await page.click(sel, { clickCount: 3 });
        await page.type(sel, value);
        return page.$eval(sel, (e) => e.value);
      };
      // Type, then check: a form that re-renders on mount can drop early keystrokes.
      for (let attempt = 0; attempt < 3; attempt++) {
        const e = await fill('form input[type=email], form input:not([type=password])', email);
        const p = await fill('form input[type=password]', 'secret123');
        if (e === email && p === 'secret123') break;
        await sleep(500);
      }
      await page.click('form button[type=submit]');
      await page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 15000 });
    }
    await page.waitForSelector('a[href^="/movies/"]', { timeout: 15000 });
    await shot('01-home');
    ok('register and reach the home page with movies', true, email);

    // ---- 2. Pick a movie that has a show tomorrow evening, via its details page
    const tomorrow = new Date(Date.now() + 86400000 + 5.5 * 3600000).toISOString().slice(0, 10);
    const shows = (await api(`/showtimes?date=${tomorrow}`)).body;
    const show = shows.find((s) => /PM$/.test(s.time) && s.availableSeats > 10) || shows[0];
    ok('API lists shows for tomorrow', show, `${show.movieId.title} at ${show.theaterId.name}, ${show.time}`);
    await page.goto(`${APP}/movies/${show.movieId._id}`, { waitUntil: 'networkidle2' });
    await page.waitForFunction((t) => document.body.innerText.includes(t), {}, show.movieId.title);
    const day = String(Number(tomorrow.slice(8)));
    // Date buttons show the day number; pick tomorrow's, then the time at the right theater.
    await page.evaluate((d) => {
      const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.split('\n').map((x) => x.trim()).includes(d) && b.innerText.length < 20);
      btn && btn.click();
    }, day);
    await sleep(300);
    await page.evaluate((theater, time) => {
      const h4 = [...document.querySelectorAll('h4')].find((h) => h.textContent === theater);
      const btn = [...h4.parentElement.querySelectorAll('button')].find((b) => b.innerText.startsWith(time));
      btn.click();
    }, show.theaterId.name, show.time);
    await shot('02-movie-details');
    await clickText(page, 'button', 'Continue to Seat Selection');
    await page.waitForSelector('button[aria-label$=", available"]', { timeout: 15000 });
    ok('movie details -> showtime -> seat map', page.url().includes(`showtimeId=${show._id}`));

    // ---- 3. A second tab watches the same seat map (real-time check)
    // A different customer, in a separate browser context (own storage), watches the same seats.
    const watcherLogin = { email: `watch_${Date.now()}@example.com`, password: 'secret123' };
    await api('/users', { method: 'POST', body: JSON.stringify({ name: 'Watcher', ...watcherLogin }) });
    const ctx = await browser.createBrowserContext();
    const watcher = await ctx.newPage();
    await watcher.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
    // Log in from inside the watcher's context so the browser stores its HttpOnly session cookie.
    await watcher.evaluate(async (apiUrl, creds) => {
      const res = await fetch(`${apiUrl}/users/login`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creds) });
      const { csrfToken: _csrf, ...user } = await res.json();
      localStorage.setItem('user', JSON.stringify(user));
    }, API, watcherLogin);
    await watcher.goto(page.url(), { waitUntil: 'networkidle2' });
    await watcher.waitForSelector('button[aria-label$=", available"]');

    // ---- 4. Select two seats and continue
    const seatIds = await page.$$eval('button[aria-label$=", available"]', (bs) => bs.slice(-12, -10).map((b) => b.getAttribute('aria-label').replace(/^Row (\w+) seat (\d+),.*$/, '$1$2')));
    for (const id of seatIds) await page.click(`button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`);
    await shot('03-seats-selected');
    await clickText(page, 'button', 'Continue to Payment');
    await page.waitForFunction(() => location.pathname.endsWith('/checkout'), { timeout: 15000 });
    // The other tab sees the seats become held, without reloading.
    await watcher.waitForFunction(
      (ids) => ids.every((id) => (document.querySelector(`button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`) || {}).getAttribute?.('aria-label')?.endsWith('locked')),
      { timeout: 8000 },
      seatIds
    ).then(() => ok('second tab sees the seats held live (Socket.IO)', true, seatIds.join(', ')), () => ok('second tab sees the seats held live (Socket.IO)', false));

    // ---- 5. Checkout: details, then Stripe
    await page.waitForSelector('#name');
    // The details are prefilled from the signed-in profile; wait for that before typing, or the
    // prefill can land mid-typing and the two values run together.
    await page.waitForFunction((em) => document.getElementById('email')?.value === em, { timeout: 15000 }, email)
      .then(() => ok('checkout prefills the customer details from the profile', true), () => ok('checkout prefills the customer details from the profile', false));
    for (const [sel, val] of [['#name', 'E2E Tester'], ['#email', email], ['#phone', '9876543210']]) {
      const cur = await page.$eval(sel, (e) => e.value);
      if (!cur) await page.type(sel, val);
    }
    await page.waitForFunction(() => /Pay ₹[\d,]+ with Stripe/.test(document.body.innerText), { timeout: 15000 });
    const payLabel = await page.evaluate(() => document.body.innerText.match(/Pay ₹([\d,]+) with Stripe/)[1]);
    const expected = Math.round(show.price * 2 * 1.05);
    ok('checkout total = 2 seats + 5% fee, from the server', Number(payLabel.replace(/,/g, '')) === expected, `₹${payLabel}`);
    await shot('04-checkout');
    const fieldValues = await page.evaluate(() => ['name', 'email', 'phone'].map((id) => `${id}=${document.getElementById(id).value}`));
    console.log('      form:', fieldValues.join(' | '));
    await clickText(page, 'button', 'with Stripe');
    await page.waitForFunction(() => location.host === 'checkout.stripe.com', { timeout: 30000 });
    ok('redirected to Stripe Checkout', true);

    // ---- 6. Pay on Stripe's hosted page with the test card
    await page.waitForFunction(() => /₹\s?[\d,]+/.test(document.body.innerText), { timeout: 30000 });
    const amountOnStripe = await page.evaluate(() => document.body.innerText.match(/₹\s?[\d,]+(\.\d\d)?/)?.[0]);
    ok('Stripe shows the same INR amount', amountOnStripe && amountOnStripe.replace(/[^\d.]/g, '').startsWith(String(expected)), amountOnStripe);
    // Card fields may sit in the page or in Stripe's embedded frames: find them by autocomplete.
    const findField = async (selectors) => {
      for (let i = 0; i < 40; i++) {
        for (const f of page.frames()) {
          for (const sel of selectors) {
            const h = await f.$(sel).catch(() => null);
            if (h && (await h.boundingBox().catch(() => null))) return h;
          }
        }
        await sleep(500);
      }
      return null;
    };
    const fields = [
      [['#cardNumber', 'input[autocomplete="cc-number"]', 'input[name="cardnumber"]', 'input[name="number"]'], '4242424242424242'],
      [['#cardExpiry', 'input[autocomplete="cc-exp"]', 'input[name="exp-date"]', 'input[name="expiry"]'], '1234'],
      [['#cardCvc', 'input[autocomplete="cc-csc"]', 'input[name="cvc"]'], '123'],
      [['#billingName', 'input[autocomplete="cc-name"]', 'input[name="billingName"]'], 'E2E Tester'],
    ];
    for (const [sels, value] of fields) {
      const h = await findField(sels);
      if (!h) {
        for (const f of page.frames()) {
          const inv = await f.evaluate(() => [...document.querySelectorAll('input')].map((i) => `#${i.id} name=${i.name} ac=${i.autocomplete}`)).catch(() => []);
          if (inv.length) console.log('      frame', f.url().slice(0, 70), inv.slice(0, 12));
        }
        throw new Error('Stripe field not found: ' + sels[0]);
      }
      await h.click();
      await h.type(value, { delay: 20 });
    }
    const postal = await findField(['#billingPostalCode', 'input[autocomplete="postal-code"]']).catch(() => null);
    if (postal) await postal.type('581301');
    await shot('05-stripe-filled');
    // Stripe's Pay button: find it by its label in the page or a frame.
    let paid = false;
    for (const f of page.frames()) {
      paid = await f.evaluate(() => {
        const b = [...document.querySelectorAll('button')].filter((x) => x.innerText.trim() === 'Pay' && x.offsetParent && !/apple|google|link/i.test(x.className + x.getAttribute('aria-label'))).pop();
        if (b) b.click();
        return !!b;
      }).catch(() => false);
      if (paid) break;
    }
    if (!paid) throw new Error('Stripe Pay button not found');

    // ---- 7. Back on FilmFlex: the return page waits for the webhook, then shows the ticket
    await page.waitForFunction(() => location.host === 'localhost:8080', { timeout: 60000 });
    ok('Stripe returns to the booking return page', page.url().includes('/booking/return'));
    await page.waitForFunction(() => location.pathname.startsWith('/confirmation/'), { timeout: 45000 });
    const code = decodeURIComponent(page.url().split('/confirmation/')[1]);
    await page.waitForFunction((c) => document.body.innerText.includes(c), { timeout: 15000 }, code);
    await shot('06-confirmation');
    ok('webhook confirmed the booking; confirmation page shows the code', /^FLX-/.test(code), code);

    // The watcher tab now shows those seats as booked, still without a reload.
    await watcher.waitForFunction(
      (ids) => ids.every((id) => document.querySelector(`button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`)?.getAttribute('aria-label').endsWith('reserved')),
      { timeout: 8000 },
      seatIds
    ).then(() => ok('second tab sees the seats booked live', true), () => ok('second tab sees the seats booked live', false));

    // ---- 8. Profile: the booking is listed; cancel it for a full refund
    await page.goto(`${APP}/profile`, { waitUntil: 'networkidle2' });
    await clickText(page, 'button', 'My Bookings');
    await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 15000 }, show.movieId.title);
    await shot('07-profile');
    await clickText(page, 'button', 'Cancel booking');
    await page.waitForFunction(() => document.body.innerText.includes('Booking cancelled'), { timeout: 20000 });
    await shot('08-cancelled');
    ok('cancel from the profile page', true);

    // Refund status arrives by webhook (refund.created / refund.updated).
    let refund;
    for (let i = 0; i < 20; i++) {
      // Read the bookings with the customer's own session cookie, from their page.
      const mine = await page.evaluate(async (apiUrl) => (await fetch(`${apiUrl}/bookings`, { credentials: 'include' })).json(), API);
      refund = (mine.find((b) => b.confirmationCode === code) || {}).refund;
      if (refund && refund.status === 'processed') break;
      await sleep(1000);
    }
    ok('Stripe refund processed in full', refund && refund.status === 'processed' && refund.amount === expected * 100 /* paise */, JSON.stringify(refund && { status: refund.status, amount: refund.amount }));
    await watcher.waitForFunction(
      (ids) => ids.every((id) => document.querySelector(`button[aria-label^="Row ${id[0]} seat ${id.slice(1)},"]`)?.getAttribute('aria-label').endsWith('available')),
      { timeout: 8000 },
      seatIds
    ).then(() => ok('seats free again in the second tab, live', true), () => ok('seats free again in the second tab, live', false));

    const relevant = consoleErrors.filter((e) => !/favicon|stripe\.com|ERR_BLOCKED|Failed to load resource/.test(e));
    relevant.forEach((e) => console.log('CONSOLE:', e.split('\n')[0].slice(0, 400)));
    ok('no JavaScript errors on FilmFlex pages', relevant.length === 0, relevant.length + ' error(s)');
  } catch (err) {
    console.log('ERROR', err.message);
    await shot('zz-failure').catch(() => {});
    console.log('URL at failure:', page.url());
    process.exitCode = 1;
  } finally {
    console.log(`\n${results.filter((r) => r.pass).length}/${results.length} checks passed`);
    await browser.close();
  }
})();
