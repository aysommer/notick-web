import { env } from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const origin = 'http://127.0.0.1:4175';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(env.CI),
  workers: 2,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
    trace: 'retain-on-failure',
    launchOptions: { executablePath: env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort --bypass-lock',
    url: origin,
  },
});
