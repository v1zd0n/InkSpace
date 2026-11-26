import {
  api,
  type LoginRequest,
  type RegisterRequest,
  toApiError,
  unwrap,
  type User,
} from './client';

/** The user of the current session, or null when nobody is logged in. */
export async function getCurrentUser(): Promise<User | null> {
  const result = await api.GET('/auth/me');
  if (result.response.status === 401) return null;
  return unwrap(result);
}

export async function login(credentials: LoginRequest): Promise<User> {
  return unwrap(await api.POST('/auth/login', { body: credentials }));
}

/** Creates an account; the API also starts a session for it. */
export async function register(account: RegisterRequest): Promise<User> {
  return unwrap(await api.POST('/auth/register', { body: account }));
}

export async function logout(): Promise<void> {
  const { response, error } = await api.POST('/auth/logout');
  if (!response.ok) throw toApiError(response, error);
}

/**
 * Deletes the person's data on our server (`DELETE /auth/me`): the sites they own alone, with
 * their pictures and published pages; shared sites stay with the other owners. Called before
 * the account itself goes, so nothing of theirs is left behind.
 */
export async function deleteMyData(): Promise<void> {
  const { response, error } = await api.DELETE('/auth/me');
  if (!response.ok) throw toApiError(response, error);
}
