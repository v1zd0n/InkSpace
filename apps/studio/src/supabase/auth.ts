import { isAuthApiError, type Session } from '@supabase/supabase-js';

import type { User } from '../api/client';
import { supabase } from './client';
import { loadMyProfile, type Profile } from './profile';

/**
 * Accounts with Supabase Auth: e-mail and password, Google and GitHub. What can go wrong comes
 * back as a `problem` the forms turn into words; the studio's `User` is the account with the
 * name of its profile.
 */

export type AuthProblem =
  | 'invalidCredentials'
  | 'emailTaken'
  | 'usernameTaken'
  | 'weakPassword'
  | 'tooManyAttempts'
  | 'emailInvalid'
  | 'unexpected';

export class AuthFailure extends Error {
  constructor(readonly problem: AuthProblem) {
    super(problem);
  }
}

export type Provider = 'google' | 'github';

/** The problem behind an error of Supabase Auth. */
export function problemOf(error: unknown): AuthProblem {
  if (!isAuthApiError(error)) return 'unexpected';
  switch (error.code) {
    case 'invalid_credentials':
      return 'invalidCredentials';
    case 'user_already_exists':
    case 'email_exists':
      return 'emailTaken';
    case 'weak_password':
      return 'weakPassword';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'tooManyAttempts';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'emailInvalid';
    default:
      return 'unexpected';
  }
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);

/** Who is signed in: the studio's user and their profile (null before the database has it). */
export interface Account {
  user: User;
  profile: Profile | null;
}

/** The account of a session, named as its profile says (or as it signed up). */
async function accountOf(session: Session): Promise<Account> {
  const profile = await loadMyProfile();
  const metadata = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  const email = session.user.email ?? '';
  const name =
    text(profile?.displayName) ?? text(metadata.display_name) ?? text(metadata.full_name) ?? email;
  return { user: { id: session.user.id, email, name }, profile };
}

/** Who is signed in, with their profile, or null. */
export async function currentAccount(): Promise<Account | null> {
  const { data } = await supabase().auth.getSession();
  return data.session ? accountOf(data.session) : null;
}

/** Who is signed in, or null. */
export async function currentUser(): Promise<User | null> {
  return (await currentAccount())?.user ?? null;
}

/** The access token of the session, for the API of the projects (null when signed out). */
export async function accessToken(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? null;
}

export async function signIn(credentials: { email: string; password: string }): Promise<Account> {
  const { data, error } = await supabase().auth.signInWithPassword(credentials);
  if (error || !data.session) throw new AuthFailure(problemOf(error));
  return accountOf(data.session);
}

/** Whether a username is free (asked before signing up, so the form can say it). */
export async function usernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase().rpc('username_available', { candidate: username });
  if (error) throw new AuthFailure('unexpected');
  return data === true;
}

/** A new account with its profile; it is signed in at once (no e-mail to confirm). */
export async function signUp(account: {
  name: string;
  username: string;
  email: string;
  password: string;
}): Promise<Account> {
  if (!(await usernameAvailable(account.username))) throw new AuthFailure('usernameTaken');
  const { data, error } = await supabase().auth.signUp({
    email: account.email,
    password: account.password,
    options: { data: { display_name: account.name, username: account.username.toLowerCase() } },
  });
  if (error || !data.session) throw new AuthFailure(problemOf(error));
  return accountOf(data.session);
}

/** Where Google and GitHub send people back to: /auth/callback, then on to `next`. */
export function callbackUrl(origin: string, next: string): string {
  const url = new URL('/auth/callback', origin);
  url.searchParams.set('redirectTo', next);
  return url.href;
}

/** The address of the provider's sign-in page; the page goes there to sign in. */
export async function providerSignInUrl(
  provider: Provider,
  redirectTo: string,
  scopes?: string,
): Promise<string> {
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true, ...(scopes && { scopes }) },
  });
  if (error || !data.url) throw new AuthFailure(problemOf(error));
  return data.url;
}

/** Sends the e-mail with a link to a new password (to /reset-password). */
export async function requestPasswordReset(email: string, origin: string): Promise<void> {
  const { error } = await supabase().auth.resetPasswordForEmail(email, {
    redirectTo: new URL('/reset-password', origin).href,
  });
  if (error) throw new AuthFailure(problemOf(error));
}

/** A new password for the signed-in account (also after the link of the e-mail). */
export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase().auth.updateUser({ password });
  if (error) throw new AuthFailure(problemOf(error));
}

export async function signOut(): Promise<void> {
  await supabase().auth.signOut();
}

/** Calls `onSignedOut` when the session ends elsewhere (another tab, an expired refresh). */
export function watchSignOut(onSignedOut: () => void): () => void {
  const { data } = supabase().auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') onSignedOut();
  });
  return () => data.subscription.unsubscribe();
}
