import type { Session } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { standInTokenScopes } from '../mocks/githubStandIn';
import { addAccount } from '../mocks/supabase/state';
import { loginAs, loginAsDemo } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { supabase } from './client';
import {
  forgetGitHubToken,
  githubConnectUrl,
  keepGitHubToken,
  linkedToGitHub,
  markGitHubSignIn,
  scopesAllow,
  storedGitHubToken,
} from './github';

const sessionOf = (user: Partial<Session['user']>, token?: string) =>
  ({
    user: { id: 'u1', app_metadata: {}, ...user },
    provider_token: token,
  }) as unknown as Session;

describe('linkedToGitHub', () => {
  it('reads the providers of the account and its identities', () => {
    expect(linkedToGitHub(null)).toBe(false);
    expect(linkedToGitHub(sessionOf({ app_metadata: { providers: ['github'] } }))).toBe(true);
    expect(linkedToGitHub(sessionOf({ app_metadata: { provider: 'github' } }))).toBe(true);
    expect(linkedToGitHub(sessionOf({ app_metadata: { providers: ['email', 'google'] } }))).toBe(
      false,
    );
    expect(
      linkedToGitHub(
        sessionOf({
          app_metadata: { providers: ['email'] },
          identities: [{ provider: 'github' }] as Session['user']['identities'],
        }),
      ),
    ).toBe(true);
  });
});

describe('scopesAllow', () => {
  it('needs public_repo for a public repository and repo for a private one', () => {
    expect(scopesAllow([], false)).toBe(false);
    expect(scopesAllow(['public_repo'], false)).toBe(true);
    expect(scopesAllow(['public_repo'], true)).toBe(false);
    expect(scopesAllow(['repo'], true)).toBe(true);
  });
});

describe('the kept GitHub token', () => {
  it('is kept in this tab only for a GitHub sign-in started here, for its account', () => {
    keepGitHubToken(sessionOf({}, 'gho_x'));
    expect(storedGitHubToken('u1')).toBeNull();

    markGitHubSignIn('public_repo');
    keepGitHubToken(sessionOf({}, 'gho_x'));
    expect(storedGitHubToken('u1')).toEqual({ token: 'gho_x', scopes: ['public_repo'] });
    expect(window.localStorage.getItem('ssb.github')).toBeNull();
    expect(storedGitHubToken('someone-else')).toBeNull();

    // The mark is used once.
    keepGitHubToken(sessionOf({}, 'gho_y'));
    expect(storedGitHubToken('u1')?.token).toBe('gho_x');

    forgetGitHubToken();
    expect(storedGitHubToken('u1')).toBeNull();
  });

  it('keeps nothing when the session has no GitHub token', () => {
    markGitHubSignIn('');
    keepGitHubToken(sessionOf({}));
    expect(storedGitHubToken('u1')).toBeNull();
  });

  it('ignores a broken value', () => {
    window.sessionStorage.setItem('ssb.github', '{oops');
    expect(storedGitHubToken('u1')).toBeNull();
  });
});

describe('githubConnectUrl', () => {
  it('links GitHub to an account that signs in another way, which stays the same account', async () => {
    loginAsDemo();
    const url = await githubConnectUrl('public_repo', '/p/x/edit?github=1');
    const answer = await mockSupabase.handle(new Request(url));
    const code = new URL(answer.headers.get('location') ?? '').searchParams.get('code') ?? '';
    const { data } = await supabase().auth.exchangeCodeForSession(code);
    expect(data.session?.user.email).toBe('demo@primer.bg');
    expect(linkedToGitHub(data.session)).toBe(true);
    keepGitHubToken(data.session);
    expect(storedGitHubToken(data.session?.user.id ?? '')?.scopes).toEqual(['public_repo']);
  });

  it('signs in with GitHub asking for the scope, and the token that comes back is kept', async () => {
    const account = addAccount(mockSupabase.state, {
      email: 'github@stand-in.test',
      password: '',
      provider: 'github',
      metadata: {},
    });
    loginAs(account.id);
    const url = await githubConnectUrl('public_repo', '/p/x/manage/publishing');
    const target = new URL(url);
    expect(target.searchParams.get('provider')).toBe('github');
    expect(target.searchParams.get('scopes')).toBe('public_repo');
    const back = new URL(target.searchParams.get('redirect_to') ?? '');
    expect(back.pathname).toBe('/auth/callback');
    expect(back.searchParams.get('redirectTo')).toBe('/p/x/manage/publishing');

    // GitHub (the stand-in) comes back with a code, which supabase-js exchanges.
    const answer = await mockSupabase.handle(new Request(url));
    const code = new URL(answer.headers.get('location') ?? '').searchParams.get('code') ?? '';
    const { data } = await supabase().auth.exchangeCodeForSession(code);
    expect(data.session).not.toBeNull();
    keepGitHubToken(data.session);
    const kept = storedGitHubToken(data.session?.user.id ?? '');
    expect(kept?.scopes).toEqual(['public_repo']);
    expect(standInTokenScopes(kept?.token ?? '')).toEqual(['public_repo']);
  });
});
