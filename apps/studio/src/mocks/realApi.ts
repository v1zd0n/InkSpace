/**
 * `VITE_REAL_API=true` in the repository's .env: in development the studio talks to the real
 * API (services/api on API_PORT) instead of the mock API. The dev server passes /api and /media
 * on to it; sign-in stays with the stand-in Supabase unless the project's keys are set (the API
 * then needs `SUPABASE_STAND_IN=true`).
 */
export function realApiTarget(env: Record<string, string>): string | null {
  if (env.VITE_REAL_API !== 'true') return null;
  return `http://127.0.0.1:${env.API_PORT || '3000'}`;
}
