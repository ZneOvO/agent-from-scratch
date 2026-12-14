import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: '*.spec.ts', fullyParallel: false, workers: 1, timeout: 60_000,
  expect: { timeout: 15_000 }, use: { browserName: 'chromium', headless: true, baseURL: 'http://127.0.0.1:3197', viewport: { width: 1440, height: 1050 }, trace: 'retain-on-failure' },
  webServer: { cwd: process.cwd(), command: 'pnpm exec tsx tests/fixtures/n07/server.ts', url: 'http://127.0.0.1:3197/api/v1/health', reuseExistingServer: false },
  reporter: [['list']], outputDir: '../../../../test-results/n07'
});
