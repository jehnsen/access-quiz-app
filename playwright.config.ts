import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3217);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 75_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${port}`,
    actionTimeout: 15_000,
    screenshot: 'only-on-failure',
    // Tracing four windows at once adds 30 seconds to closing them.
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm start',
    url: `http://localhost:${port}/health`,
    // A fresh, empty set of players for every run.
    env: { PORT: String(port), DATABASE_PATH: ':memory:' },
    reuseExistingServer: !process.env.CI,
  },
});
