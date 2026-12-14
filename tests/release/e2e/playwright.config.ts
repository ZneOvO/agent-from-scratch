import { defineConfig } from '@playwright/test';
// Reuses accepted N09 scenarios in an actual installed Edge headless process.
// The explicit deterministic N09 wire is a test source, never real-provider evidence.
export default defineConfig({ testDir: '.', testMatch: '*.spec.ts', workers: 1, timeout: 120_000,
  expect: { timeout: 15_000 }, use: { browserName: 'chromium', channel: 'msedge', headless: true, baseURL: 'http://127.0.0.1:3199', viewport: { width: 1440, height: 1050 }, trace: 'off' },
  webServer: { cwd: process.cwd(), command: 'pnpm exec tsx tests/fixtures/n09/server.ts', url: 'http://127.0.0.1:3199/api/v1/health', reuseExistingServer: false }, reporter: [['list']], outputDir: '../../../test-results/r01-edge'
});
