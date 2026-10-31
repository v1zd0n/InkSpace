import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { supabaseSettings } from './config';

let client: SupabaseClient | null = null;

/** Where the studio's Supabase is (the real project, or the stand-in). */
export function settings() {
  return supabaseSettings(import.meta.env, window.location.origin);
}

/**
 * The studio's one Supabase client: sign-in with PKCE (Google and GitHub come back to
 * /auth/callback with a code it exchanges by itself), the session kept in the browser and
 * refreshed while the studio is open.
 */
export function supabase(): SupabaseClient {
  if (!client) {
    const { url, key, storageKey } = settings();
    client = createClient(url, key, {
      auth: {
        flowType: 'pkce',
        storageKey,
        persistSession: true,
        detectSessionInUrl: true,
        // Tests run without timers that outlive them.
        autoRefreshToken: import.meta.env.MODE !== 'test',
      },
    });
  }
  return client;
}
