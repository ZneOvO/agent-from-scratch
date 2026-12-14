import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: '*.spec.ts', fullyParallel: false, workers: 1, timeout: 45_000,
  expect: { timeout: 20_000 },
  use: { browserName: 'chromium', headless: true, baseURL: 'http://127.0.0.1:3187', viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure' },
  webServer: { cwd: process.cwd(), command: 'pnpm exec tsx tests/fixtures/g01/server.ts', url: 'http://127.0.0.1:3187/api/v1/health', reuseExistingServer: false },
  reporter: [['list']], outputDir: '../../../../test-results/g01',
});
