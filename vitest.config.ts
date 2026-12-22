import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)) } },
  test: {
    include: ['packages/**/*.{test,spec}.{ts,tsx}', 'apps/**/*.{test,spec}.{ts,tsx}', 'tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**', 'tests/integration/canvas-workbench/course.spec.ts', 'tests/integration/canvas-loop/course.spec.ts', 'tests/integration/workshop-guidance/*.spec.ts'],
    environment: 'node',
    // Real TypeScript semantic checks exceed Vitest's 5s default on Windows.
    testTimeout: 30_000,
    // Bound CPU/memory contention between compiler and DOM integration tests.
    maxWorkers: 2,
    // maxWorkers 只管这一次运行。几个工作目录一起跑时，靠它在整台电脑上排队。
    globalSetup: ['./tests/setup/queue.ts'],
    // Windows fork workers can stall while importing the integrated suites.
    pool: 'threads',
    restoreMocks: true
  }
});
