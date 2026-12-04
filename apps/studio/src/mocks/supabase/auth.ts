import { bearerToken, readToken, unsignedToken } from '../../supabase/token';
import { standInGitHubToken } from '../githubStandIn';
import { addAccount, type MockAuthUser, type MockState, type Provider } from './state';

/**
 * The stand-in of Supabase Auth (GoTrue): sign-up and sign-in with a password, sessions and
 * their refresh, the signed-in user, a password reset e-mail (sent nowhere) and sign-in with
 * Google or GitHub, which signs in a made-up account of that provider at once (GitHub's session
 * carries a stand-in `provider_token` with the scopes asked for, see ../githubStandIn.ts).
 */

const hour = 3600;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** An error as Supabase Auth gives it (`error_code`, read by supabase-js). */
function authError(status: number, code: string, message: string, extra = {}): Response {
  return json({ error_code: code, msg: message, ...extra }, status);
}

/** The user as Supabase Auth describes it. */
export function userJson(user: MockAuthUser) {
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: user.createdAt,
    confirmed_at: user.createdAt,
    phone: '',
    app_metadata: {
      provider: user.provider,
      providers: user.github ? [user.provider, 'github'] : [user.provider],
    },
    user_metadata: user.metadata,
    identities: [],
    created_at: user.createdAt,
    updated_at: user.createdAt,
    is_anonymous: false,
  };
}

/** A new session of an account: an access token for an hour and a refresh token. */
export function sessionFor(state: MockState, user: MockAuthUser) {
  const now = Math.floor(Date.now() / 1000);
  const refresh = crypto.randomUUID();
  state.refreshTokens.set(refresh, user.id);
  return {
    access_token: unsignedToken({
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      aud: 'authenticated',
      iat: now,
      exp: now + hour,
      user_metadata: user.metadata,
      app_metadata: { provider: user.provider },
    }),
    token_type: 'bearer',
    expires_in: hour,
    expires_at: now + hour,
    refresh_token: refresh,
    user: userJson(user),
  };
}

/** The account a request is sent by (its bearer token), if any. */
export function caller(state: MockState, request: Request): MockAuthUser | null {
  const token = bearerToken(request.headers.get('authorization'));
  const claims = token ? readToken(token) : null;
  if (!claims || (claims.exp !== undefined && claims.exp * 1000 < Date.now())) return null;
  return state.users.get(claims.sub) ?? null;
}

async function body(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const findByEmail = (state: MockState, email: string) =>
  [...state.users.values()].find((user) => user.email.toLowerCase() === email.toLowerCase());

/** The sign-in of a provider: a made-up account of it, the same every time. */
function providerAccount(state: MockState, provider: Provider): MockAuthUser {
  const email = `${provider}@stand-in.test`;
  return (
    findByEmail(state, email) ??
    addAccount(state, {
      email,
      password: '',
      provider,
      metadata:
        provider === 'github'
          ? { user_name: 'github-artist', full_name: 'GitHub Artist' }
          : { full_name: 'Google Artist' },
    })
  );
}

/** Answers a request to `/auth/v1/…` (`route` is the part after it). */
export async function handleAuth(
  state: MockState,
  request: Request,
  route: string,
): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  if (route === 'signup' && method === 'POST') {
    const input = await body(request);
    const email = text(input.email).trim();
    const password = text(input.password);
    if (!emailPattern.test(email)) {
      return authError(400, 'email_address_invalid', 'Unable to validate email address');
    }
    if (password.length < 6) {
      return authError(422, 'weak_password', 'Password should be at least 6 characters.', {
        weak_password: { reasons: ['length'] },
      });
    }
    if (findByEmail(state, email)) {
      return authError(422, 'user_already_exists', 'User already registered');
    }
    const metadata = typeof input.data === 'object' && input.data !== null ? input.data : {};
    const user = addAccount(state, {
      email,
      password,
      provider: 'email',
      metadata: metadata as Record<string, unknown>,
    });
    return json(sessionFor(state, user));
  }

  if (route === 'token' && method === 'POST') {
    const grant = url.searchParams.get('grant_type');
    const input = await body(request);
    if (grant === 'password') {
      const user = findByEmail(state, text(input.email).trim());
      if (!user || !user.password || user.password !== text(input.password)) {
        return authError(400, 'invalid_credentials', 'Invalid login credentials');
      }
      return json(sessionFor(state, user));
    }
    if (grant === 'refresh_token') {
      const userId = state.refreshTokens.get(text(input.refresh_token));
      const user = userId ? state.users.get(userId) : undefined;
      if (!user) return authError(400, 'refresh_token_not_found', 'Invalid Refresh Token');
      state.refreshTokens.delete(text(input.refresh_token));
      return json(sessionFor(state, user));
    }
    if (grant === 'pkce') {
      const userId = state.codes.get(text(input.auth_code));
      const user = userId ? state.users.get(userId) : undefined;
      if (!user) return authError(400, 'flow_state_not_found', 'Invalid flow state');
      const code = text(input.auth_code);
      state.codes.delete(code);
      const scopes = state.githubCodes.get(code);
      state.githubCodes.delete(code);
      // Like Supabase: the provider's token comes only with the session of that sign-in.
      return json(
        scopes === undefined
          ? sessionFor(state, user)
          : { ...sessionFor(state, user), provider_token: standInGitHubToken(scopes) },
      );
    }
    return authError(400, 'validation_failed', 'Unsupported grant type');
  }

  if (route === 'user') {
    const user = caller(state, request);
    if (!user) return authError(401, 'bad_jwt', 'Invalid token');
    if (method === 'GET') return json(userJson(user));
    if (method === 'PUT') {
      const input = await body(request);
      if (typeof input.password === 'string') {
        if (input.password.length < 6) {
          return authError(422, 'weak_password', 'Password should be at least 6 characters.', {
            weak_password: { reasons: ['length'] },
          });
        }
        user.password = input.password;
      }
      if (typeof input.email === 'string') {
        const other = findByEmail(state, input.email);
        if (other && other.id !== user.id) {
          return authError(
            422,
            'email_exists',
            'A user with this email address has already been registered',
          );
        }
        user.email = input.email.trim();
      }
      if (typeof input.data === 'object' && input.data !== null) {
        user.metadata = { ...user.metadata, ...(input.data as Record<string, unknown>) };
      }
      return json(userJson(user));
    }
  }

  // Linking GitHub to the signed-in account: the address of GitHub's page, as JSON.
  if (route === 'user/identities/authorize' && method === 'GET') {
    const user = caller(state, request);
    if (!user) return authError(401, 'bad_jwt', 'Invalid token');
    const visit = crypto.randomUUID();
    state.linking.set(visit, user.id);
    const target = new URL(url.href.replace('/user/identities/authorize', '/authorize'));
    target.searchParams.set('linking', visit);
    return json({ url: target.href });
  }

  if (route === 'logout' && method === 'POST') {
    const user = caller(state, request);
    if (user) {
      for (const [token, owner] of state.refreshTokens) {
        if (owner === user.id) state.refreshTokens.delete(token);
      }
    }
    return new Response(null, { status: 204 });
  }

  if (route === 'recover' && method === 'POST') return json({});

  // A full page visit (development only): the provider "signs in" at once and comes back.
  if (route === 'authorize' && method === 'GET') {
    const provider = url.searchParams.get('provider');
    const back = url.searchParams.get('redirect_to');
    if ((provider !== 'google' && provider !== 'github') || !back) {
      return authError(400, 'validation_failed', 'Unsupported provider');
    }
    const code = crypto.randomUUID();
    const linking = state.users.get(state.linking.get(url.searchParams.get('linking') ?? '') ?? '');
    if (linking) linking.github = true;
    state.codes.set(code, (linking ?? providerAccount(state, provider)).id);
    if (provider === 'github') state.githubCodes.set(code, url.searchParams.get('scopes') ?? '');
    const target = new URL(back);
    target.searchParams.set('code', code);
    return new Response(null, { status: 302, headers: { location: target.href } });
  }

  return authError(404, 'not_found', 'Not found');
}
