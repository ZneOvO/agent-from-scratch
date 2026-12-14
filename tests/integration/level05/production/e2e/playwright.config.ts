import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
export default defineConfig({ testDir: '.', testMatch: 'production.spec.ts', workers: 1, timeout: 60000, expect: { timeout: 15000 },
  use: { browserName: 'chromium', channel: 'msedge', headless: true, baseURL: 'http://127.0.0.1:30915', viewport: { width: 1440, height: 1000 } },
  webServer: { cwd: process.cwd(), command: 'pnpm start', url: 'http://127.0.0.1:30915/api/v1/health', reuseExistingServer: false, env: { PORT: '30915', NODE_ENV: 'production', LOCALAPPDATA: resolve('test-results/g01-production-data') } },
  outputDir: resolve('test-results/g01-production'), reporter: [['list']],
});
