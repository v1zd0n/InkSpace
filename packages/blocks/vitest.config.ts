import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // html-validate loads its rules on first use; on a busy machine that alone can take seconds.
    testTimeout: 20_000,
  },
});
