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
  }
);
