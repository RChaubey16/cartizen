import { defineConfig, devices } from '@playwright/test';
import { API_URL, WEB_URL } from './e2e/support/env.ts';

const CI = Boolean(process.env['CI']);

/** The tests build the app into their own folder, next to a running `pnpm dev`. */
const WEB_ENV = {
  NODE_ENV: 'production',
  NEXT_DIST_DIR: '.next-e2e',
  NEXT_PUBLIC_API_URL: API_URL,
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    // Locally the installed Chrome saves a download; CI uses Playwright's own browser.
    ...(CI ? {} : { channel: 'chrome' }),
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      grep: /@phone/,
    },
  ],
  webServer: [
    {
      command: 'node e2e/support/prepare.ts',
      url: `${API_URL}/health/ready`,
      timeout: 180_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
    {
      command: 'next build && next start --port 3100',
      url: WEB_URL,
      env: WEB_ENV,
      timeout: 240_000,
    },
  ],
});
