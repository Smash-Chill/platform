import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Flat config, deliberately small. The compiler does most of the work: strict
// TypeScript with noUncheckedIndexedAccess and exactOptionalPropertyTypes already
// catches what a large rule set would. These rules cover what types cannot see.
export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      // CLAUDE.md conventions: TypeScript strict, no `any`.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Unused values are usually a mistake; an underscore prefix marks a deliberate one.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // The engine must stay pure and deterministic, and screens must not guess at state.
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },

  // The web app: browser globals and the hooks rules.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },

  // The engine: no browser and no Node globals, which is the point of non-negotiable 2.
  // A stray `window` or `process` here fails lint as well as typecheck.
  {
    files: ['packages/engine/**/*.ts'],
    languageOptions: { globals: {} },
  },

  // The service worker is neither a browser page nor Node: it has its own globals
  // (self, caches, clients) and no DOM.
  {
    files: ['apps/web/public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },

  // Config files and scripts run in Node.
  {
    files: ['**/*.config.{js,ts}', 'scripts/**/*.{js,mjs}', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
);
