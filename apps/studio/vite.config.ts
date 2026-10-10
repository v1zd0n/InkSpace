import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    // Serves the mock service worker script during `vite dev` only; production builds never get it.
    { ...msw({ mode: 'worker-only' }), apply: 'serve' },
  ],
  server: {
    // Transform the entry and the mock API before the first request, so a cold start is quick.
    warmup: { clientFiles: ['./src/main.tsx', './src/mocks/browser.ts'] },
  },
  test: {
    // Like a browser, happy-dom prints failed requests ("GET … 401 (Unauthorized)"); many tests
    // check such failures on purpose, so those lines are expected.
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Whole-app tests type into forms and wait for routes; slow machines need more than 5 s.
    testTimeout: 20_000,
  },
});
