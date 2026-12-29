import { defineConfig, devices } from '@playwright/test';

const productionPwa = process.env.E2E_PRODUCTION_PWA === '1';
const baseURL = process.env.E2E_BASE_URL ?? (productionPwa ? 'http://127.0.0.1:4173' : 'http://127.0.0.1:5173');
const webServerPort = new URL(baseURL).port || (baseURL.startsWith('https:') ? '443' : '80');
const chromiumLaunchOptions = process.env.PLAYWRIGHT_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
  : undefined;
const acquisitionBrowserTests = /(?:notification-center|browser-accessibility|local-role-workspaces|shared-customer-proof|yard-owner-acquisition|provider-entry|provider-invitation-progress)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  outputDir: '/tmp/yardfolio-playwright-results',
  fullyParallel: false,
  retries: 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'line',
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium-mobile',
      testIgnore: productionPwa ? [] : /service-worker-production\.spec\.ts/,
      use: { ...devices['Pixel 7'], launchOptions: chromiumLaunchOptions },
    },
    {
      name: 'chromium-desktop',
      testMatch: acquisitionBrowserTests,
      use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunchOptions },
    },
    {
      name: 'firefox-desktop',
      testMatch: acquisitionBrowserTests,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit-mobile',
      testMatch: acquisitionBrowserTests,
      use: { ...devices['iPhone 13'] },
    },
  ],
  webServer: {
    command: `npm run ${productionPwa ? 'preview' : 'dev'} -- --host 127.0.0.1 --port ${webServerPort} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI && !productionPwa,
    timeout: 120_000,
  },
});
