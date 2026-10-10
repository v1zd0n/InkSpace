import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // announce() works with the DOM.
    environment: 'happy-dom',
  },
});
