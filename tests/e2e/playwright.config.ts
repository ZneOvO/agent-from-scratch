// 端到端测试：对构建后的静态页面运行，模型请求由 Playwright 拦截应答。不联网，不需要 key。
// 构建输出在 test-results/e2e-web，不动 dist/web。
import { existsSync } from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

const root = process.cwd(), port = Number(process.env.E2E_PORT ?? 41730), site = `${root}/test-results/e2e-web`, vite = 'node node_modules/vite/bin/vite.js';
// 默认用 Playwright 自带的 Chromium，没装就用本机的 Edge。想指定就设 E2E_BROWSER_CHANNEL。
const channel = process.env.E2E_BROWSER_CHANNEL ?? (existsSync(chromium.executablePath()) ? undefined : 'msedge');
export default defineConfig({
  globalSetup: '../setup/queue.ts', testDir: '.', testMatch: '*.spec.ts', workers: 2, fullyParallel: true, timeout: 180_000, expect: { timeout: 15_000 },
  use: { browserName: 'chromium', ...(channel ? { channel } : {}), headless: true, actionTimeout: 15_000, screenshot: 'only-on-failure', trace: 'retain-on-failure', baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1440, height: 1000 } },
  webServer: { cwd: root, command: `${vite} build --outDir "${site}" && ${vite} preview --outDir "${site}" --port ${port}`, url: `http://127.0.0.1:${port}/`, reuseExistingServer: false, timeout: 120_000 },
  reporter: [['list']], outputDir: `${root}/test-results/e2e`,
});
