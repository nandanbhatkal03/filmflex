/* Accessibility and responsive-layout scan of every FilmFlex page.
 *
 * Runs axe-core (WCAG 2.0/2.1 A and AA rules) in your installed Chrome on each
 * customer and admin page, and checks that no page scrolls sideways on a 375 px
 * wide phone screen. Exits with 1 if any page has a serious or critical
 * violation, or overflows on mobile.
 *
 * Needs the API, the frontend and an admin account (ADMIN_EMAIL / ADMIN_PASSWORD,
 * read from the environment or from backend/.env). Registers one throwaway
 * customer (a11y_...@example.com) per run.
 *
 *   npm run a11y            # CHROME_PATH, APP_URL and API_URL override the defaults
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const APP = process.env.APP_URL || 'http://localhost:8080';
const API = process.env.API_URL || 'http://localhost:5000/api';
const CHROME =
  process.env.CHROME_PATH ||
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome');
const AXE_SOURCE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const FAIL_ON = new Set(['serious', 'critical']);

function adminCredentials() {
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) return { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
  const envFile = path.join(__dirname, '..', 'backend', '.env');
  const env = Object.fromEntries(
    fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
  return { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD };
}

const getJson = async (p) => (await fetch(`${API}${p}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Log in from inside the page, as the app does: CSRF token first, then the login call (sets the HttpOnly cookie). */
async function apiLogin(page, { email, password, name, register = false, admin = false }) {
  return page.evaluate(
    async ({ api, email, password, name, register, admin }) => {
      const { csrfToken } = await (await fetch(`${api}/csrf`, { credentials: 'include' })).json();
      const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken };
      if (register) await fetch(`${api}/users`, { method: 'POST', credentials: 'include', headers, body: JSON.stringify({ name, email, password }) });
      const res = await fetch(`${api}/users/${admin ? 'admin/' : ''}login`, {
        method: 'POST',
        credentials: 'include',
        headers: admin ? { ...headers, 'X-Auth-Scope': 'admin' } : headers,
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) return res.status;
      const { csrfToken: _c, ...user } = await res.json();
      localStorage.setItem(admin ? 'adminUser' : 'user', JSON.stringify(user));
      return res.status;
    },
    { api: API, email, password, name, register, admin },
  );
}

async function settle(page) {
  // Wait for spinners (role=status or animate-spin) to go away, then a moment for charts.
  await page.waitForFunction(() => !document.querySelector('.animate-spin, [role="status"]'), { timeout: 15000 }).catch(() => {});
  await sleep(600);
}

async function scan(page, url) {
  // Uncaught exceptions while the page loads and settles count as a failure too.
  const jsErrors = [];
  const onError = (e) => jsErrors.push(String(e.message || e).split('\n')[0]);
  page.on('pageerror', onError);
  await page.setViewport({ width: 1366, height: 900 });
  await page.goto(url, { waitUntil: 'networkidle2' });
  await settle(page);
  const landed = new URL(page.url()).pathname;
  await page.evaluate(AXE_SOURCE);
  const result = await page.evaluate(() =>
    window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] }),
  );
  // Responsive: nothing may make a phone-sized page scroll sideways.
  await page.setViewport({ width: 375, height: 800, isMobile: true, hasTouch: true });
  await sleep(500);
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
      .map((el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 3).join('.') : ''} (right edge ${Math.round(el.getBoundingClientRect().right)}px)`);
    return { scrollWidth: document.documentElement.scrollWidth, viewport: vw, wide };
  });
  page.off('pageerror', onError);
  return { url, landed, violations: result.violations, overflow, jsErrors };
}

(async () => {
  const [movies, theaters, showtimes] = await Promise.all([
    getJson('/movies?status=active&limit=1'),
    getJson('/theaters?status=active&limit=1'),
    getJson('/showtimes?limit=1'),
  ]);
  const movieId = movies[0]?._id;
  const theaterId = theaters[0]?._id;
  const show = showtimes[0];

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const results = [];
  try {
    // Logged out
    const anon = await browser.createBrowserContext();
    const p0 = await anon.newPage();
    for (const route of ['/login', '/register', '/forgot-password']) results.push(await scan(p0, APP + route));

    // Customer
    const customer = await browser.createBrowserContext();
    const p1 = await customer.newPage();
    await p1.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
    const status = await apiLogin(p1, { email: `a11y_${Date.now()}@example.com`, password: 'secret123', name: 'A11y Scan', register: true });
    if (status !== 200) throw new Error(`customer login failed: ${status}`);
    const customerRoutes = [
      '/', '/movies', `/movies/${movieId}`, '/theaters', `/theaters/${theaterId}`, '/showtimes', '/offers',
      '/help', '/faq', '/contact', '/terms', '/profile',
    ];
    if (show) customerRoutes.push(`/movies/${show.movieId?._id || movieId}/booking?showtimeId=${show._id}`);
    for (const route of customerRoutes) results.push(await scan(p1, APP + route));

    // Admin
    const adminCtx = await browser.createBrowserContext();
    const p2 = await adminCtx.newPage();
    await p2.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
    const adminStatus = await apiLogin(p2, { ...adminCredentials(), admin: true });
    if (adminStatus !== 200) throw new Error(`admin login failed: ${adminStatus}`);
    for (const route of ['/admin', '/admin/movies', '/admin/theaters', '/admin/showtimes', '/admin/analytics', '/admin/settings']) {
      results.push(await scan(p2, APP + route));
    }
  } finally {
    await browser.close();
  }

  // Report
  let failing = 0;
  const byRule = new Map();
  for (const r of results) {
    const route = r.url.replace(APP, '');
    const bad = r.violations.filter((v) => FAIL_ON.has(v.impact));
    const mobileOk = r.overflow.scrollWidth <= r.overflow.viewport + 1;
    if (bad.length || !mobileOk || r.jsErrors.length) failing++;
    const redirected = r.landed !== new URL(r.url).pathname ? `  (landed on ${r.landed})` : '';
    console.log(`${bad.length || !mobileOk || r.jsErrors.length ? 'FAIL' : 'PASS'}  ${route}${redirected}`);
    for (const e of r.jsErrors) console.log(`      js-error ${e}`);
    for (const v of r.violations) {
      console.log(`      ${v.impact.padEnd(8)} ${v.id}: ${v.help} (${v.nodes.length}x) e.g. ${v.nodes[0].target.join(' ')}`);
      if (process.env.A11Y_DETAIL) {
        for (const n of v.nodes.slice(0, Number(process.env.A11Y_DETAIL) || 5)) {
          const d = (n.any[0] || n.all[0] || n.none[0] || {}).data || {};
          const colours = d.fgColor ? ` [${d.fgColor} on ${d.bgColor} = ${d.contrastRatio}:1, needs ${d.expectedContrastRatio}]` : '';
          console.log(`               ${n.target.join(' ')}${colours}  ${n.html.slice(0, 110).replace(/\s+/g, ' ')}`);
        }
      }
      const e = byRule.get(v.id) || { impact: v.impact, pages: 0, nodes: 0 };
      e.pages++;
      e.nodes += v.nodes.length;
      byRule.set(v.id, e);
    }
    if (!mobileOk) console.log(`      mobile   page is ${r.overflow.scrollWidth}px wide on a ${r.overflow.viewport}px screen: ${r.overflow.wide.join('; ')}`);
  }
  console.log('\nBy rule:');
  for (const [id, e] of [...byRule].sort((a, b) => b[1].nodes - a[1].nodes)) console.log(`  ${e.impact.padEnd(8)} ${id}: ${e.nodes} element(s) on ${e.pages} page(s)`);
  console.log(`\n${results.length - failing}/${results.length} pages pass (no serious/critical axe violations, no sideways scrolling at 375 px, no uncaught JS errors)`);
  process.exit(failing ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
