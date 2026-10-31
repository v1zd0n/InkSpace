import { caller, json } from './auth';
import { type MockAuthUser, type MockState, usernamePattern } from './state';

/**
 * The stand-in of the database functions (`/rest/v1/rpc/<name>`): the same names, arguments,
 * answers and error codes as supabase/migrations, so the studio cannot tell them apart.
 */

/** A function's error: PostgREST answers it with the code as the message. */
export class RpcError extends Error {
  constructor(
    readonly code: string,
    readonly status = 400,
  ) {
    super(code);
  }
}

export interface RpcContext {
  state: MockState;
  /** The signed-in account, or null for a request with only the publishable key. */
  user: MockAuthUser | null;
}

type Args = Record<string, unknown>;
type Rpc = (context: RpcContext, args: Args) => unknown;

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function signedIn({ user }: RpcContext): MockAuthUser {
  // Functions only for the signed-in: PostgREST refuses the anonymous role.
  if (!user) throw new RpcError('42501', 401);
  return user;
}

function myProfile({ state }: RpcContext, id: string) {
  const profile = state.profiles.get(id);
  const settings = state.settings.get(id);
  if (!profile || !settings) return null;
  return {
    id: profile.id,
    username: profile.username,
    display_name: profile.display_name,
    bio: profile.bio,
    avatar_path: profile.avatar_path,
    show_online: settings.show_online,
    preferences: settings.preferences,
  };
}

export const rpcs: Record<string, Rpc> = {
  username_available({ state }, args) {
    const candidate = (text(args.candidate) ?? '').toLowerCase();
    return (
      usernamePattern.test(candidate) &&
      ![...state.profiles.values()].some((profile) => profile.username === candidate)
    );
  },

  my_profile(context) {
    return myProfile(context, signedIn(context).id);
  },

  update_my_profile(context, args) {
    const me = signedIn(context);
    const profile = context.state.profiles.get(me.id);
    const settings = context.state.settings.get(me.id);
    if (!profile || !settings) throw new RpcError('not_signed_in');

    const username = text(args.new_username)?.trim().toLowerCase();
    if (username !== undefined) {
      if (!usernamePattern.test(username)) throw new RpcError('invalid_username');
      const taken = [...context.state.profiles.values()].some(
        (other) => other.username === username && other.id !== me.id,
      );
      if (taken) throw new RpcError('username_taken');
    }
    const name = text(args.new_display_name)?.trim();
    if (name !== undefined && (name.length < 1 || name.length > 60)) {
      throw new RpcError('invalid_display_name');
    }
    const bio = text(args.new_bio)?.trim();
    if (bio !== undefined && bio.length > 160) throw new RpcError('invalid_bio');
    const avatar = text(args.new_avatar_path);
    if (avatar !== null && !avatar.startsWith(`${me.id}/`)) throw new RpcError('invalid_avatar');

    if (username !== undefined) profile.username = username;
    if (name !== undefined) profile.display_name = name;
    if (bio !== undefined) profile.bio = bio;
    if (args.clear_avatar === true) profile.avatar_path = null;
    else if (avatar !== null) profile.avatar_path = avatar;
    if (typeof args.new_show_online === 'boolean') settings.show_online = args.new_show_online;
    return myProfile(context, me.id);
  },

  save_my_preferences(context, args) {
    const me = signedIn(context);
    const preferences = args.new_preferences;
    if (
      typeof preferences !== 'object' ||
      preferences === null ||
      Array.isArray(preferences) ||
      JSON.stringify(preferences).length > 8192
    ) {
      throw new RpcError('invalid_preferences');
    }
    const settings = context.state.settings.get(me.id);
    if (settings) settings.preferences = preferences as Record<string, unknown>;
    return null;
  },

  heartbeat(context) {
    const me = signedIn(context);
    const settings = context.state.settings.get(me.id);
    if (settings) settings.last_seen = new Date().toISOString();
    return null;
  },

  profile_by_username(context, args) {
    signedIn(context);
    const wanted = (text(args.wanted) ?? '').toLowerCase();
    const profile = [...context.state.profiles.values()].find((item) => item.username === wanted);
    if (!profile) return null;
    const { id, username, display_name, bio, avatar_path } = profile;
    return { id, username, display_name, bio, avatar_path };
  },

  delete_my_account(context) {
    const me = signedIn(context);
    const { state } = context;
    state.users.delete(me.id);
    state.profiles.delete(me.id);
    state.settings.delete(me.id);
    for (const [token, owner] of state.refreshTokens) {
      if (owner === me.id) state.refreshTokens.delete(token);
    }
    return null;
  },
};

/** Answers `POST /rest/v1/rpc/<name>` like PostgREST. */
export async function handleRpc(
  state: MockState,
  request: Request,
  name: string,
): Promise<Response> {
  const rpc = rpcs[name];
  if (!rpc || request.method.toUpperCase() !== 'POST') {
    return json({ code: 'PGRST202', message: `Could not find the function public.${name}` }, 404);
  }
  let args: Args = {};
  try {
    const value: unknown = await request.json();
    if (typeof value === 'object' && value !== null) args = value as Args;
  } catch {
    // No arguments.
  }
  try {
    const result = rpc({ state, user: caller(state, request) }, args);
    return result === null || result === undefined
      ? new Response(null, { status: 204 })
      : json(result);
  } catch (error) {
    if (error instanceof RpcError && error.code === '42501') {
      const message = `permission denied for function ${name}`;
      return json({ code: '42501', message, details: null, hint: null }, 401);
    }
    if (error instanceof RpcError) {
      return json({ code: 'P0001', message: error.code, details: null, hint: null }, error.status);
    }
    throw error;
  }
}
