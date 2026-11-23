import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';

import { standInKey, standInPath } from '../../supabase/standIn';
import { demoAccount, demoUserId } from '../demoAccount';
import { standInTokenScopes } from '../githubStandIn';
import { createMockSupabase, type MockSupabase } from './index';
import { usernameFrom } from './state';

const origin = 'http://stand-in.test';

let mock: MockSupabase;

/** A supabase-js client that talks to the stand-in directly, with its own session. */
function client(): SupabaseClient {
  const storage = new Map<string, string>();
  return createClient(`${origin}${standInPath}`, standInKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, value),
        removeItem: (key) => void storage.delete(key),
      },
    },
    global: { fetch: (input, init) => mock.handle(new Request(input, init)) },
  });
}

beforeEach(() => {
  mock = createMockSupabase();
});

describe('the stand-in Supabase: accounts', () => {
  it('signs up with a profile of the given username and name, and signs in again', async () => {
    const ana = client();
    const { data, error } = await ana.auth.signUp({
      email: 'ana@primer.bg',
      password: 'dobra-parola',
      options: { data: { username: 'ana', display_name: 'Ана' } },
    });
    expect(error).toBeNull();
    expect(data.session?.user.email).toBe('ana@primer.bg');
    expect((await ana.rpc('my_profile')).data).toEqual({
      id: data.user?.id,
      username: 'ana',
      display_name: 'Ана',
      bio: '',
      avatar_path: null,
      show_online: true,
      preferences: {},
    });

    const again = await client().auth.signInWithPassword({
      email: 'ana@primer.bg',
      password: 'dobra-parola',
    });
    expect(again.data.user?.id).toBe(data.user?.id);
  });

  it('refuses a taken e-mail, a short password and wrong credentials with their codes', async () => {
    const someone = client();
    const taken = await someone.auth.signUp({
      email: demoAccount.email,
      password: 'dobra-parola',
    });
    expect(taken.error?.code).toBe('user_already_exists');
    const short = await someone.auth.signUp({ email: 'new@primer.bg', password: 'abc' });
    expect(short.error?.code).toBe('weak_password');
    const wrong = await someone.auth.signInWithPassword({
      email: demoAccount.email,
      password: 'nope',
    });
    expect(wrong.error?.code).toBe('invalid_credentials');
  });

  it('refreshes a session, changes the password and signs out', async () => {
    const demo = client();
    await demo.auth.signInWithPassword({
      email: demoAccount.email,
      password: demoAccount.password,
    });
    const refreshed = await demo.auth.refreshSession();
    expect(refreshed.data.session?.user.id).toBe(demoUserId);
    expect((await demo.auth.updateUser({ password: 'nova-parola' })).error).toBeNull();
    await demo.auth.signOut();
    expect((await demo.auth.getSession()).data.session).toBeNull();
    const withNew = await client().auth.signInWithPassword({
      email: demoAccount.email,
      password: 'nova-parola',
    });
    expect(withNew.error).toBeNull();
  });

  it('signs in with Google at once and exchanges the code for a session', async () => {
    const answer = await mock.handle(
      new Request(
        `${origin}${standInPath}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(
          'http://localhost:5173/auth/callback?redirectTo=%2Fprojects',
        )}`,
      ),
    );
    expect(answer.status).toBe(302);
    const back = new URL(answer.headers.get('location') ?? '');
    expect(back.pathname).toBe('/auth/callback');
    expect(back.searchParams.get('redirectTo')).toBe('/projects');
    const exchange = await mock.handle(
      new Request(`${origin}${standInPath}/auth/v1/token?grant_type=pkce`, {
        method: 'POST',
        body: JSON.stringify({ auth_code: back.searchParams.get('code'), code_verifier: 'v' }),
      }),
    );
    const session = (await exchange.json()) as { user: { email: string } };
    expect(session.user.email).toBe('google@stand-in.test');
  });

  it('gives a GitHub sign-in a stand-in GitHub token with the scopes asked for', async () => {
    const signIn = async (scopes: string | null) => {
      const query = new URLSearchParams({
        provider: 'github',
        redirect_to: 'http://localhost:5173/auth/callback',
      });
      if (scopes !== null) query.set('scopes', scopes);
      const answer = await mock.handle(
        new Request(`${origin}${standInPath}/auth/v1/authorize?${query.toString()}`),
      );
      const code = new URL(answer.headers.get('location') ?? '').searchParams.get('code');
      const exchange = await mock.handle(
        new Request(`${origin}${standInPath}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          body: JSON.stringify({ auth_code: code, code_verifier: 'v' }),
        }),
      );
      return (await exchange.json()) as {
        provider_token?: string;
        user: { email: string; app_metadata: { providers: string[] } };
      };
    };
    const linked = await signIn('public_repo');
    expect(linked.user.app_metadata.providers).toEqual(['github']);
    expect(standInTokenScopes(linked.provider_token ?? '')).toEqual(['public_repo']);
    expect(standInTokenScopes((await signIn(null)).provider_token ?? '')).toEqual([]);
  });
});

describe('the stand-in Supabase: profiles', () => {
  it('tells which usernames are free, signed in or not', async () => {
    const anonymous = client();
    expect((await anonymous.rpc('username_available', { candidate: 'Demo' })).data).toBe(false);
    expect((await anonymous.rpc('username_available', { candidate: 'novo' })).data).toBe(true);
    expect((await anonymous.rpc('username_available', { candidate: 'не' })).data).toBe(false);
  });

  it('changes the profile and refuses what does not fit, with the database codes', async () => {
    const demo = client();
    await demo.auth.signInWithPassword({
      email: demoAccount.email,
      password: demoAccount.password,
    });
    const changed = await demo.rpc('update_my_profile', {
      new_display_name: ' Демо ',
      new_bio: 'Рисувам сайтове.',
      new_show_online: false,
    });
    expect(changed.data).toMatchObject({
      display_name: 'Демо',
      bio: 'Рисувам сайтове.',
      show_online: false,
      username: 'demo',
    });

    await client().auth.signUp({
      email: 'ana@primer.bg',
      password: 'dobra-parola',
      options: { data: { username: 'ana' } },
    });
    const taken = await demo.rpc('update_my_profile', { new_username: 'ANA' });
    expect(taken.error?.message).toBe('username_taken');
    const invalid = await demo.rpc('update_my_profile', { new_username: 'а б' });
    expect(invalid.error?.message).toBe('invalid_username');
    const elsewhere = await demo.rpc('update_my_profile', { new_avatar_path: 'other/a.webp' });
    expect(elsewhere.error?.message).toBe('invalid_avatar');

    expect((await demo.rpc('profile_by_username', { wanted: 'Ana' })).data).toMatchObject({
      username: 'ana',
      display_name: 'ana',
    });
    expect((await client().rpc('my_profile')).error?.code).toBe('42501');
  });

  it('makes usernames free by adding digits, like the database', () => {
    const state = mock.state;
    expect(usernameFrom(state, 'Demo', 'x', () => 0.5)).toBe('demo5500');
    expect(usernameFrom(state, undefined, 'ivan.petrov', () => 0)).toBe('ivan.petrov');
    expect(usernameFrom(state, 'мария', 'm', () => 0)).toBe('artist');
    expect(usernameFrom(state, '', 'ab', () => 0)).toBe('artistab');
  });

  it("keeps preferences (not the shared demo account's) and deletes an account", async () => {
    const ana = client();
    await ana.auth.signUp({ email: 'ana@primer.bg', password: 'dobra-parola' });
    await ana.rpc('save_my_preferences', { new_preferences: { contrast: 'high' } });
    expect((await ana.rpc('my_profile')).data).toMatchObject({
      preferences: { contrast: 'high' },
    });
    expect((await ana.rpc('save_my_preferences', { new_preferences: [1] })).error?.message).toBe(
      'invalid_preferences',
    );

    const demo = client();
    await demo.auth.signInWithPassword({
      email: demoAccount.email,
      password: demoAccount.password,
    });
    await demo.rpc('save_my_preferences', { new_preferences: { contrast: 'high' } });
    expect((await demo.rpc('my_profile')).data).toMatchObject({ preferences: {} });
    await demo.rpc('delete_my_account');
    expect(mock.state.profiles.has(demoUserId)).toBe(false);
    const gone = await client().auth.signInWithPassword({
      email: demoAccount.email,
      password: demoAccount.password,
    });
    expect(gone.error?.code).toBe('invalid_credentials');
  });
});

describe('the stand-in Supabase: pictures', () => {
  it('keeps a picture in the own folder, shows it to anyone and removes it', async () => {
    const demo = client();
    await demo.auth.signInWithPassword({
      email: demoAccount.email,
      password: demoAccount.password,
    });
    const picture = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });

    const own = await demo.storage.from('avatars').upload(`${demoUserId}/a.webp`, picture);
    expect(own.error).toBeNull();
    const other = await demo.storage.from('avatars').upload('someone/a.webp', picture);
    expect(other.error).not.toBeNull();
    const text = await demo.storage
      .from('avatars')
      .upload(`${demoUserId}/a.txt`, new Blob(['x'], { type: 'text/plain' }));
    expect(text.error).not.toBeNull();

    const url = demo.storage.from('avatars').getPublicUrl(`${demoUserId}/a.webp`).data.publicUrl;
    const shown = await mock.handle(new Request(url));
    expect(shown.headers.get('content-type')).toBe('image/webp');
    expect([...new Uint8Array(await shown.arrayBuffer())]).toEqual([1, 2, 3]);

    await demo.storage.from('avatars').remove([`${demoUserId}/a.webp`]);
    expect((await mock.handle(new Request(url))).status).toBe(404);
  });
});
