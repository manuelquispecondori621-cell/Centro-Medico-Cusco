import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env['PLAYWRIGHT_BASE_URL'] ?? 'http://127.0.0.1:3000';
const useSystemChrome =
  !process.env['PLAYWRIGHT_USE_BUNDLED_CHROMIUM'] &&
  existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(useSystemChrome ? { channel: 'chrome' as const } : {}),
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm exec tsx scripts/e2e/e2e-api-server.ts',
      url: 'http://127.0.0.1:4000/api/v1/health/ready',
      reuseExistingServer: !process.env['CI'],
      timeout: 90000,
    },
    {
      command: 'pnpm --filter @clinica/web start',
      url: `${baseURL}/api/health`,
      reuseExistingServer: !process.env['CI'],
      timeout: 90000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: 'http://127.0.0.1:4000/api/v1',
        INTERNAL_API_URL: 'http://127.0.0.1:4000/api/v1',
      },
    },
  ],
});
