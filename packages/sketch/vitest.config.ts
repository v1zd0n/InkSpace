import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // A whole page recognized from a drawing takes about a second; on a busy machine (CI runs
    // lint, types, tests and builds at once) it can take more than the default 5 s.
    testTimeout: 20_000,
  },
});
