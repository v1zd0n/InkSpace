import type { MockAuthUser, MockState } from './state';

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

export type Args = Record<string, unknown>;
export type Rpc = (context: RpcContext, args: Args) => unknown;

export const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/** The signed-in account; PostgREST refuses the anonymous role the functions only for them. */
export function signedIn({ user }: RpcContext): MockAuthUser {
  if (!user) throw new RpcError('42501', 401);
  return user;
}
