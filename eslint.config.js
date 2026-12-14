import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['release/**', 'node_modules/**', 'dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'docs/plans/blue-white-progressive-ui/supporting/reference/capture-reference.cjs', 'docs/plans/canvas-visual-interaction-overhaul/supporting/preview-check.cjs', 'docs/plans/canvas-visual-interaction-overhaul/supporting/blue-preview-check.cjs', 'docs/plans/workshop-runtime-guidance-polish/supporting/reference/check-workshop-runtime.cjs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly' } },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] }
  },
  {
    // 要在浏览器里跑的代码不能用 Node 专有的全局对象。导入方面的限制在 scripts/check-boundaries.mjs。
    files: ['packages/*/src/**/*.{ts,tsx}', 'packages/levels/server/**/*.ts', 'apps/web/src/**/*.{ts,tsx}', 'apps/web/phase0/**/*.ts'],
    ignores: ['apps/web/src/**/*.{test,spec}.{ts,tsx}', 'apps/web/src/**/harness/**', 'apps/web/src/**/e2e/**'],
    rules: { 'no-restricted-globals': ['error', ...['Buffer', 'process', 'require', 'module', 'global', 'setImmediate', 'clearImmediate', '__dirname', '__filename'].map(name => ({ name, message: '浏览器里没有这个全局对象。' }))] }
  }
);
