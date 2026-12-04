import type { Session } from '@supabase/supabase-js';

import { callbackUrl } from './auth';
import { supabase } from './client';

/**
 * The signed-in person's GitHub, for "Създай GitHub репо". Supabase hands out GitHub's own
 * token (`provider_token`) only once, in the session right after the GitHub sign-in, and drops
 * it when the session is refreshed. So the studio keeps it from /auth/callback:
 *
 * - in `sessionStorage`, not `localStorage`: it lives only as long as this tab, is not shared
 *   with other tabs and is gone when the tab closes, yet survives the full-page visit to GitHub
 *   and back; it is tied to the account it came with and forgotten at sign-out;
 * - with the scopes it was asked for (`public_repo` when signing in), so the studio knows when it
 *   must ask GitHub again ("Свържи GitHub", with `public_repo` or `repo`);
 * - never logged, and sent only to the API's GitHub endpoint, which does not keep it.
 */

/** `public_repo` may create public repositories; `repo` also private ones. */
export type GitHubScope = 'public_repo' | 'repo';

export interface GitHubConnection {
  token: string;
  scopes: string[];
}

const tokenKey = 'ssb.github';
const pendingKey = 'ssb.github.pending';

interface StoredConnection extends GitHubConnection {
  userId: string;
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Whether the session's account signs in with GitHub (alone or besides other ways). */
export function linkedToGitHub(session: Pick<Session, 'user'> | null): boolean {
  if (!session) return false;
  const meta = (session.user.app_metadata ?? {}) as { provider?: unknown; providers?: unknown };
  const providers = Array.isArray(meta.providers) ? meta.providers : [meta.provider];
  return (
    providers.includes('github') ||
    (session.user.identities ?? []).some((identity) => identity.provider === 'github')
  );
}

/** Whether the signed-in account is linked to GitHub. */
export async function githubLinked(): Promise<boolean> {
  const { data } = await supabase().auth.getSession();
  return linkedToGitHub(data.session);
}

/** Whether a token with these scopes may create a repository (a private one needs `repo`). */
export function scopesAllow(scopes: readonly string[], privateRepository: boolean): boolean {
  return scopes.includes('repo') || (!privateRepository && scopes.includes('public_repo'));
}

/** The GitHub token kept for this account in this tab, or null. */
export function storedGitHubToken(userId: string): GitHubConnection | null {
  try {
    const value = JSON.parse(storage()?.getItem(tokenKey) ?? 'null') as StoredConnection | null;
    if (!value || value.userId !== userId || typeof value.token !== 'string') return null;
    return { token: value.token, scopes: Array.isArray(value.scopes) ? value.scopes : [] };
  } catch {
    return null;
  }
}

/** Forgets the token (sign-out, or GitHub refused it). */
export function forgetGitHubToken(): void {
  storage()?.removeItem(tokenKey);
}

/** Called right before going to GitHub to sign in: the scopes asked for (empty: none). */
export function markGitHubSignIn(scopes: string): void {
  storage()?.setItem(pendingKey, scopes);
}

/**
 * At /auth/callback: keeps GitHub's token of a GitHub sign-in this tab started, with the scopes
 * it asked for. A Google sign-in, or one started elsewhere, keeps nothing.
 */
export function keepGitHubToken(session: Session | null): void {
  const store = storage();
  const pending = store?.getItem(pendingKey);
  store?.removeItem(pendingKey);
  if (!store || pending === null || pending === undefined) return;
  if (!session?.provider_token) return;
  const value: StoredConnection = {
    userId: session.user.id,
    token: session.provider_token,
    scopes: pending.split(/[\s,]+/).filter(Boolean),
  };
  store.setItem(tokenKey, JSON.stringify(value));
}

/**
 * "Свържи GitHub": the address of GitHub's sign-in asking for the scope to create repositories;
 * GitHub comes back to /auth/callback and on to `next` (the page the person was on). An account
 * that signs in another way gets GitHub linked to it, so it stays the same account; Supabase must
 * allow that ("manual linking"), else the error's code is `manual_linking_disabled`.
 */
export async function githubConnectUrl(scope: GitHubScope, next: string): Promise<string> {
  const options = {
    redirectTo: callbackUrl(window.location.origin, next),
    scopes: scope,
    skipBrowserRedirect: true,
  };
  const auth = supabase().auth;
  const { data, error } = (await githubLinked())
    ? await auth.signInWithOAuth({ provider: 'github', options })
    : await auth.linkIdentity({ provider: 'github', options });
  if (error) throw error;
  if (!data.url) throw new Error('GitHub sign-in could not start');
  markGitHubSignIn(scope);
  return data.url;
}
