import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = !!process.env['CI'];

/**
 * Smoke tests run against the production build under the real `/aidle/` base.
 * Locally the web server builds first, so a stale `dist/` is never tested; CI
 * builds in an earlier step and only serves.
 * Projects: `desktop` and `pixel7` (Chromium) run on every PR; `iphone`
 * (WebKit) runs in the deploy workflow (decisions.md D8).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/aidle/`,
    // The service worker would cache between tests and make runs flaky.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'pixel7', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: isCI ? 'npm run preview' : 'npm run build && npm run preview',
    url: `http://localhost:${PORT}/aidle/`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
