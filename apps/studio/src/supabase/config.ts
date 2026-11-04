import { standInKey, standInPath, standInStorageKey } from './standIn';

/** Where the studio's Supabase is and how it keeps the session there. */
export interface SupabaseSettings {
  url: string;
  key: string;
  /** True for the stand-in of src/mocks/supabase, false for the real project. */
  standIn: boolean;
  /** Where the browser keeps the session; apart for the two, so they never mix. */
  storageKey: string;
}

type Env = Record<string, string | boolean | undefined>;

/**
 * The real project when `.env` names it (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`);
 * the stand-in on the studio's own origin in tests, in the e2e tests (`VITE_SUPABASE_MOCK=1`)
 * and when the keys are missing, so the studio never reaches the real project from a test.
 */
export function supabaseSettings(env: Env, origin: string): SupabaseSettings {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const key =
    typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
      ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
      : '';
  const standIn = env.MODE === 'test' || env.VITE_SUPABASE_MOCK === '1' || !url || !key;
  if (standIn) {
    return {
      url: new URL(standInPath, origin).href,
      key: standInKey,
      standIn,
      storageKey: standInStorageKey,
    };
  }
  return { url, key, standIn, storageKey: 'ssb.supabase' };
}
