import { defineConfig, devices } from '@playwright/test';

// Separate from the usual dev port (5173), so a running `pnpm dev` does not get in the way.
const port = 5174;

/** Browser tests: every route is checked with axe, and the main flows by keyboard only. */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'bg-BG',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // The dev server runs the mock API, so the tests need no backend.
    command: `pnpm exec vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    // Nothing listens at the agent's address, so the mock draws from its library and never
    // reaches a real drawing assistant on this machine (tests that need one answer for it); and
    // the stand-in Supabase of the dev server, never the real project.
    env: { VITE_AGENT_URL: 'http://127.0.0.1:9', VITE_SUPABASE_MOCK: '1' },
    timeout: 120_000,
  },
});
