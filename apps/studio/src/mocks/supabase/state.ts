import { demoAccount, demoUserId } from '../demoAccount';
import { emptyFriends, type MockFriends } from './friends';
import { emptyRooms, type MockRooms } from './rooms';

/**
 * What the stand-in Supabase keeps: accounts, profiles and files, in memory. It answers like
 * the real project (supabase/migrations) for development without keys, the e2e tests and the
 * unit tests; it imports nothing outside the stand-in, so the dev server can run it too.
 */

export type Provider = 'email' | 'google' | 'github';

export interface MockAuthUser {
  id: string;
  email: string;
  password: string;
  provider: Provider;
  /** GitHub was linked to an account that signs in another way. */
  github?: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface MockProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  created_at: string;
}

export interface MockSettings {
  preferences: Record<string, unknown>;
  show_online: boolean;
  last_seen: string | null;
}

export interface MockFile {
  type: string;
  bytes: Uint8Array;
  owner: string;
}

export interface MockState {
  users: Map<string, MockAuthUser>;
  profiles: Map<string, MockProfile>;
  settings: Map<string, MockSettings>;
  /** Refresh tokens and the accounts they belong to. */
  refreshTokens: Map<string, string>;
  /** Codes of a sign-in with Google or GitHub that wait to be exchanged for a session. */
  codes: Map<string, string>;
  /** The GitHub scopes a sign-in's code was asked with (it gets a stand-in GitHub token). */
  githubCodes: Map<string, string>;
  /** The account GitHub is being linked to, by a made-up state of the visit to GitHub. */
  linking: Map<string, string>;
  /** Files by `<bucket>/<path>`. */
  files: Map<string, MockFile>;
  /** Requests, friendships, blocks, invite links and notifications. */
  friends: MockFriends;
  /** Rooms, their people, the steps of their drawing and their chat. */
  rooms: MockRooms;
}

/** The rules of a username, as in the database: a-z, 0-9, _ and ., 3 to 20 characters. */
export const usernamePattern = /^[a-z0-9_.]{3,20}$/;

/** A free username from what someone asked for or from their e-mail (like `username_from`). */
export function usernameFrom(
  state: MockState,
  wanted: string | undefined,
  fallback: string,
  random: () => number = Math.random,
): string {
  let base = (wanted || fallback || 'artist').toLowerCase().replace(/[^a-z0-9_.]/g, '');
  if (base.length < 3) base = `artist${base}`;
  const taken = (name: string) =>
    [...state.profiles.values()].some((profile) => profile.username === name);
  let candidate = base.slice(0, 20);
  while (taken(candidate)) {
    candidate = `${base.slice(0, 16)}${1000 + Math.floor(random() * 9000)}`;
  }
  return candidate;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The name a new account shows (like `handle_new_user`). */
export function displayNameFrom(metadata: Record<string, unknown>, email: string): string {
  const name =
    text(metadata.display_name) ||
    text(metadata.full_name) ||
    text(metadata.name) ||
    text(metadata.user_name) ||
    email.split('@')[0] ||
    'Artist';
  return name.slice(0, 60);
}

/** A new account with its profile and settings, as the database trigger makes them. */
export function addAccount(
  state: MockState,
  account: Omit<MockAuthUser, 'createdAt' | 'id'> & { id?: string },
): MockAuthUser {
  const now = new Date().toISOString();
  const user: MockAuthUser = { ...account, id: account.id ?? crypto.randomUUID(), createdAt: now };
  state.users.set(user.id, user);
  const local = user.email.split('@')[0] ?? '';
  const wanted = [user.metadata.username, user.metadata.user_name, user.metadata.preferred_username]
    .map(text)
    .find(Boolean);
  state.profiles.set(user.id, {
    id: user.id,
    username: usernameFrom(state, wanted, local),
    display_name: displayNameFrom(user.metadata, user.email),
    bio: '',
    avatar_path: null,
    created_at: now,
  });
  state.settings.set(user.id, { preferences: {}, show_online: true, last_seen: null });
  return user;
}

/** An empty state with the demo account (its id is the one the mock API knows). */
export function createState(): MockState {
  const state: MockState = {
    users: new Map(),
    profiles: new Map(),
    settings: new Map(),
    refreshTokens: new Map(),
    codes: new Map(),
    githubCodes: new Map(),
    linking: new Map(),
    files: new Map(),
    friends: emptyFriends(),
    rooms: emptyRooms(),
  };
  addAccount(state, {
    id: demoUserId,
    email: demoAccount.email,
    password: demoAccount.password,
    provider: 'email',
    metadata: { username: 'demo', display_name: demoAccount.name },
  });
  return state;
}
