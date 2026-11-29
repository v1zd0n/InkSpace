import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import i18next from 'eslint-plugin-i18next';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/node_modules/**',
      // MediaPipe's runtime, copied by apps/studio/scripts/vision-files.mjs.
      'apps/studio/public/vision/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Small Node scripts, e.g. code generation in packages/blocks/scripts.
    files: ['**/scripts/**/*.{js,mjs}'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    // The studio's service worker (production only), a plain script the browser runs alone.
    files: ['apps/studio/public/sw.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { caches: 'readonly', fetch: 'readonly', self: 'readonly', URL: 'readonly' },
    },
  },
  {
    // The Cloudflare Workers (the published sites, the status page): plain modules on workerd.
    files: ['infra/cloudflare/**/*.js'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        crypto: 'readonly',
        fetch: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        TextDecoder: 'readonly',
        TextEncoder: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    files: ['apps/studio/**/*.{jsx,tsx}'],
    ...jsxA11y.flatConfigs.strict,
  },
  {
    files: ['apps/studio/**/*.{js,jsx,ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
  },
  {
    // UI text comes from translation keys: no literal text in JSX, nor in the attributes
    // people read or hear. Tests may use literal text.
    files: ['apps/studio/src/**/*.tsx'],
    ignores: ['apps/studio/src/**/*.test.tsx'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          'jsx-attributes': {
            include: ['alt', 'aria-label', 'aria-description', 'label', 'placeholder', 'title'],
          },
        },
      ],
    },
  },
  prettier,
);
