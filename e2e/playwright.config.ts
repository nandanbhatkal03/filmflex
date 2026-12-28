import { defineConfig } from '@playwright/test';

/*
 * Browser tests against a running FilmFlex (API + frontend). They use your installed Chrome
 * by default; set PW_CHANNEL=chromium to use Playwright's own browser instead
 * (`npx playwright install chromium`, free).
 *
 *   npm test          booking flow with real Stripe test-mode Checkout (needs `stripe listen`)
 *   npm run a11y      accessibility + mobile layout scan of 22 pages
 *
 * APP_URL and API_URL override http://localhost:8080 and http://localhost:5000/api.
 */
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list', { printSteps: true }], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    channel: process.env.PW_CHANNEL === 'chromium' ? undefined : process.env.PW_CHANNEL || 'chrome',
    headless: true,
    viewport: { width: 1366, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'booking', testMatch: /booking-flow\.spec\.ts/, timeout: 4 * 60_000 },
    { name: 'a11y', testMatch: /a11y\.spec\.ts/, timeout: 60_000 },
  ],
});
