/**
 * Where the stand-in Supabase answers on the studio's own origin (src/mocks/supabase), and the
 * key the studio sends it. Without the project's keys, in tests and in the e2e tests the studio
 * talks to it instead of the real project.
 */
export const standInPath = '/__supabase';

/** Like the real publishable key, not a secret. */
export const standInKey = 'sb_publishable_stand_in';

/** Where the browser keeps a session of the stand-in (tests put one there to sign in). */
export const standInStorageKey = 'ssb.supabase.stand-in';
