import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  resolve: { alias: { '@agent-learning/contracts': fileURLToPath(new URL('../../../packages/contracts/src/index.ts', import.meta.url)) } },
  test: { include: ['scripts/debug/level05/production-connector.test.ts'], environment: 'node', testTimeout: 30000, maxWorkers: 1, restoreMocks: true }
});
