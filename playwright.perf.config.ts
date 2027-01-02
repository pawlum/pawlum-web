import { defineConfig } from '@playwright/test';
import baseConfig from './playwright.config';

/**
 * Strictly opt-in Playwright performance & stress configuration.
 * Runs single-worker (`workers: 1`) for quiet CPU usage and stable, low-noise telemetry.
 */
export default defineConfig({
  ...baseConfig,
  testDir: './tests/perf',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  webServer: {
    ...baseConfig.webServer,
    command: 'npx ng serve --configuration production --host 127.0.0.1 --port 4200',
    reuseExistingServer: false,
  },
});
