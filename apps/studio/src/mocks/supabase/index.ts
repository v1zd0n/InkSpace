import { standInPath } from '../../supabase/standIn';
import { handleAuth, json, sessionFor } from './auth';
import { handleRpc } from './rpc';
import { createState, type MockState } from './state';
import { handleStorage } from './storage';

/**
 * The stand-in Supabase: answers the studio's supabase-js like the real project, at
 * `<origin>/__supabase`. Unit tests reach it through MSW, development and the e2e tests through
 * the dev server (`mockSupabase` in vite.config.ts), where every browser shares one state.
 */

export interface MockSupabase {
  /** Answers one request of supabase-js. */
  handle(request: Request): Promise<Response>;
  /** A session of an account, as signing in would give it (tests sign in with it). */
  session(userId: string): ReturnType<typeof sessionFor>;
  /** Back to the demo account alone. */
  reset(): void;
  readonly state: MockState;
}

export function createMockSupabase(): MockSupabase {
  let state = createState();
  return {
    get state() {
      return state;
    },
    reset() {
      state = createState();
    },
    session(userId) {
      const user = state.users.get(userId);
      if (!user) throw new Error(`The stand-in Supabase has no account ${userId}`);
      return sessionFor(state, user);
    },
    async handle(request) {
      const path = new URL(request.url).pathname;
      const start = path.indexOf(standInPath);
      const route = start < 0 ? path : path.slice(start + standInPath.length);
      const [, service = '', version = '', ...rest] = route.split('/');
      const tail = rest.join('/');
      if (version === 'v1' && service === 'auth') return handleAuth(state, request, tail);
      if (version === 'v1' && service === 'rest' && rest[0] === 'rpc') {
        return handleRpc(state, request, rest.slice(1).join('/'));
      }
      if (version === 'v1' && service === 'storage') return handleStorage(state, request, tail);
      return json({ message: `The stand-in Supabase does not answer ${route}` }, 404);
    },
  };
}
