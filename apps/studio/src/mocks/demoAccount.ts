/**
 * Ready-made account for trying the studio with `pnpm dev`: the mock API and the stand-in
 * Supabase both know it (it has no other imports, so the dev server can read it too).
 */
export const demoAccount = {
  name: 'Демо потребител',
  email: 'demo@primer.bg',
  password: 'demo-parola',
} as const;

/** The demo account's id in both mocks, so its sample projects are found after logging in. */
export const demoUserId = 'user-demo';
