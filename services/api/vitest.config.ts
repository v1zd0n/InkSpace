import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Creates the test database (if needed) and runs the migrations once before all tests.
    globalSetup: ['./src/test/globalSetup.ts'],
    // All test files share one real database, so they run one after another.
    fileParallelism: false,
    // argon2 hashing is deliberately slow.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
