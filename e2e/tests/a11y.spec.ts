/*
 * Accessibility and responsive-layout scan of every FilmFlex page: axe-core (WCAG 2.0/2.1
 * A and AA rules) on each customer and admin page, no sideways scrolling on a 375 px wide
 * phone screen, and no uncaught JavaScript errors. A page fails on a serious or critical
 * axe violation; minor and moderate ones are printed but do not fail it.
 *
 * Needs the API, the frontend and the admin account (ADMIN_EMAIL / ADMIN_PASSWORD from the
 * environment or backend/.env). Registers one throwaway customer (a11y_...@example.com).
 * A11Y_DETAIL=5 prints the offending elements (and colours, for contrast) of each rule.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { APP, adminCredentials, apiLogin, getJson } from './helpers';

const FAIL_ON = new Set(['serious', 'critical']);
const DETAIL = Number(process.env.A11Y_DETAIL || 0);

interface Ids {
  movieId: string;
  theaterId: string;
  booking: string | null;
}
let ids: Ids;

test.beforeAll(async () => {
  const [movies, theaters, showtimes] = await Promise.all([
    getJson<{ _id: string }[]>('/movies?status=active&limit=1'),
    getJson<{ _id: string }[]>('/theaters?status=active&limit=1'),
    getJson<{ _id: string; movieId?: { _id: string } | null }[]>('/showtimes?limit=1'),
  ]);
  const show = showtimes[0];
  ids = {
    movieId: movies[0]?._id,
    theaterId: theaters[0]?._id,
    booking: show ? `/movies/${show.movieId?._id || movies[0]?._id}/booking?showtimeId=${show._id}` : null,
  };
});

/** Fills the ids that only exist at run time into a route pattern. */
const resolve = (route: string) =>
  route.replace(':movieId', ids.movieId).replace(':theaterId', ids.theaterId).replace(':booking', ids.booking ?? '');

async function settle(page: Page) {
  // Wait for spinners to go away, then a moment for charts and transitions.
  await page.waitForFunction(() => !document.querySelector('.animate-spin, [role="status"]'), null, { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function scan(page: Page, route: string) {
  const jsErrors: string[] = [];
  const onError = (e: Error) => jsErrors.push(String(e.message).split('\n')[0]);
  page.on('pageerror', onError);
  try {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(APP + route, { waitUntil: 'networkidle' });
    await settle(page);
    const landed = new URL(page.url()).pathname;
    const scanned = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    // What is inside an embedded player from another site (the YouTube trailer) is that
    // site's markup, not ours: leave it out. Our <iframe> element itself is still checked
    // (it needs a title), and so is everything in a same-origin frame.
    const frameSelectors = [...new Set(scanned.violations.flatMap((v) => v.nodes.filter((n) => n.target.length > 1).map((n) => String(n.target[0]))))];
    const foreign = new Set(
      await page.evaluate((selectors) => selectors.filter((sel) => {
        const src = (document.querySelector(sel) as HTMLIFrameElement | null)?.src;
        return Boolean(src) && new URL(src as string, location.href).origin !== location.origin;
      }), frameSelectors),
    );
    const violations = scanned.violations
      .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !(n.target.length > 1 && foreign.has(String(n.target[0])))) }))
      .filter((v) => v.nodes.length > 0);

    // Responsive: nothing may make a phone-sized page scroll sideways.
    await page.setViewportSize({ width: 375, height: 800 });
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const wide = [...document.querySelectorAll('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.right <= vw + 1 || r.width === 0) return false;
          // Report the element that is too wide itself, not every ancestor stretched by it.
          if ([...el.children].some((c) => c.getBoundingClientRect().right > vw + 1)) return false;
          if (getComputedStyle(el).position === 'fixed') return false;
          // Inside a horizontal scroller (e.g. the genre chips) is fine.
          for (let p = el.parentElement; p; p = p.parentElement) {
            const s = getComputedStyle(p);
            if (/(auto|scroll|hidden)/.test(s.overflowX) && p.clientWidth < p.scrollWidth + 1 && p !== document.body && p !== document.documentElement) return false;
          }
          return true;
        })
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''} (right edge ${Math.round(el.getBoundingClientRect().right)}px)`);
      return { scrollWidth: document.documentElement.scrollWidth, viewport: vw, wide };
    });
    return { landed, violations, overflow, jsErrors };
  } finally {
    page.off('pageerror', onError);
  }
}

/** One test per page; all pages of a group share one logged-in browser context. */
function scanGroup(name: string, routes: string[], login?: (page: Page) => Promise<void>) {
  test.describe(name, () => {
    let page: Page;
    test.beforeAll(async ({ browser }: { browser: Browser }) => {
      page = await (await browser.newContext()).newPage();
      if (login) {
        await page.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
        await login(page);
      }
    });
    test.afterAll(async () => page.context().close());

    for (const pattern of routes) {
      test(pattern, async () => {
        const route = resolve(pattern);
        test.skip(pattern === ':booking' && !ids.booking, 'no showtime in the database');
        const r = await scan(page, route);
        const report: string[] = [];
        if (r.landed !== new URL(APP + route).pathname) report.push(`(landed on ${r.landed})`);
        for (const e of r.jsErrors) report.push(`js-error ${e}`);
        for (const v of r.violations) {
          report.push(`${String(v.impact).padEnd(8)} ${v.id}: ${v.help} (${v.nodes.length}x) e.g. ${v.nodes[0].target.join(' ')}`);
          for (const n of v.nodes.slice(0, DETAIL)) {
            const d = ((n.any[0] || n.all[0] || n.none[0] || {}) as { data?: Record<string, unknown> }).data || {};
            const colours = d.fgColor ? ` [${d.fgColor} on ${d.bgColor} = ${d.contrastRatio}:1, needs ${d.expectedContrastRatio}]` : '';
            report.push(`    ${n.target.join(' ')}${colours}  ${n.html.slice(0, 110).replace(/\s+/g, ' ')}`);
          }
        }
        const mobileOk = r.overflow.scrollWidth <= r.overflow.viewport + 1;
        if (!mobileOk) report.push(`mobile: page is ${r.overflow.scrollWidth}px wide on a ${r.overflow.viewport}px screen: ${r.overflow.wide.join('; ')}`);
        if (report.length) console.log(`${route}\n  ${report.join('\n  ')}`);

        const blocking = r.violations.filter((v) => FAIL_ON.has(String(v.impact))).map((v) => `${v.impact} ${v.id}`);
        expect.soft(blocking, 'serious or critical axe violations').toEqual([]);
        expect.soft(mobileOk, `no sideways scrolling at 375 px (${r.overflow.wide.join('; ')})`).toBe(true);
        expect.soft(r.jsErrors, 'uncaught JavaScript errors').toEqual([]);
      });
    }
  });
}

scanGroup('logged out', ['/login', '/register', '/forgot-password']);

scanGroup(
  'customer',
  ['/', '/movies', '/movies/:movieId', '/theaters', '/theaters/:theaterId', '/showtimes', '/offers', '/help', '/faq', '/contact', '/terms', '/profile', ':booking'],
  async (page) => {
    const status = await apiLogin(page, { email: `a11y_${Date.now()}@example.com`, password: 'secret123', name: 'A11y Scan', register: true });
    expect(status, 'customer login').toBe(200);
  },
);

scanGroup(
  'admin',
  ['/admin', '/admin/movies', '/admin/theaters', '/admin/showtimes', '/admin/analytics', '/admin/settings'],
  async (page) => {
    const status = await apiLogin(page, { ...adminCredentials(), admin: true });
    expect(status, 'admin login').toBe(200);
  },
);
