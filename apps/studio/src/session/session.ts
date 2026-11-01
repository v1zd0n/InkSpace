import { type MiddlewareFunction, redirect } from 'react-router';

import type { User } from '../api/client';
import { loginPathFor } from '../paths';
import { currentAccount } from '../supabase/auth';
import { safeRedirectPath } from './safeRedirect';
import { useSessionStore } from './sessionStore';

let pendingCheck: Promise<Awaited<ReturnType<typeof currentAccount>>> | null = null;

/** The logged-in user. Asks Supabase only the first time; later calls use the session store. */
export async function ensureSession(): Promise<User | null> {
  const { status, user } = useSessionStore.getState();
  if (status !== 'unknown') return user;

  pendingCheck ??= currentAccount().finally(() => {
    pendingCheck = null;
  });
  const current = await pendingCheck;
  useSessionStore.getState().setAccount(current);
  return current?.user ?? null;
}

/** Returns the user, or throws a redirect to the login page that comes back to `request`. */
export async function requireUser(request: Request): Promise<User> {
  const user = await ensureSession();
  if (!user) throw redirect(loginPathFor(request.url));
  return user;
}

/** Login and registration make no sense when logged in: go where the user wanted instead. */
export async function redirectIfLoggedIn(request: Request): Promise<void> {
  if (!(await ensureSession())) return;
  throw redirect(safeRedirectPath(new URL(request.url).searchParams.get('redirectTo')));
}

/** Route middleware for pages that need a logged-in user. */
export const requireUserMiddleware: MiddlewareFunction = async ({ request }) => {
  await requireUser(request);
};

/** Route middleware for the login and registration pages. */
export const guestOnlyMiddleware: MiddlewareFunction = async ({ request }) => {
  await redirectIfLoggedIn(request);
};
