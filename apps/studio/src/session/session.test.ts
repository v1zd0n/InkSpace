import { afterEach, describe, expect, it, vi } from 'vitest';

import { loginAsDemo } from '../test/renderApp';
import { ensureSession, redirectIfLoggedIn, requireUser } from './session';
import { useSessionStore } from './sessionStore';

/** The demo account signed in with Supabase, as the studio sees it. */
function startDemoSession() {
  const demo = loginAsDemo();
  return { id: demo.id, email: demo.email, name: demo.name };
}

async function thrownBy(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => {
      throw new Error('expected a throw');
    },
    (thrown: unknown) => thrown,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('session store', () => {
  it('knows whether someone is logged in', () => {
    expect(useSessionStore.getState().status).toBe('unknown');

    useSessionStore.getState().setUser({ id: 'u1', email: 'ana@primer.bg', name: 'Ана' });
    expect(useSessionStore.getState().status).toBe('authenticated');

    useSessionStore.getState().setUser(null);
    expect(useSessionStore.getState()).toMatchObject({ status: 'anonymous', user: null });
  });
});

describe('ensureSession', () => {
  it('asks Supabase once and remembers the answer', async () => {
    const demo = startDemoSession();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const [first, second] = await Promise.all([ensureSession(), ensureSession()]);
    const third = await ensureSession();

    expect(first).toEqual(demo);
    expect(second).toEqual(demo);
    expect(third).toEqual(demo);
    // The session is in the browser; only the profile's name is asked for, once.
    const asked = fetchSpy.mock.calls.map(([input]) =>
      String(input instanceof Request ? input.url : input),
    );
    expect(asked.filter((url) => url.includes('/rpc/my_profile'))).toHaveLength(1);
  });

  it('returns null when nobody is logged in', async () => {
    await expect(ensureSession()).resolves.toBeNull();
    expect(useSessionStore.getState().status).toBe('anonymous');
  });
});

describe('requireUser', () => {
  it('returns the logged-in user', async () => {
    const demo = startDemoSession();
    await expect(requireUser(new Request('http://localhost/projects'))).resolves.toEqual(demo);
  });

  it('sends anonymous visitors to the login page and back afterwards', async () => {
    const thrown = await thrownBy(requireUser(new Request('http://localhost/p/demo-blog/edit')));

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get('Location')).toBe(
      '/login?redirectTo=%2Fp%2Fdemo-blog%2Fedit',
    );
  });
});

describe('redirectIfLoggedIn', () => {
  it('lets anonymous visitors stay', async () => {
    await expect(
      redirectIfLoggedIn(new Request('http://localhost/login')),
    ).resolves.toBeUndefined();
  });

  it('sends logged-in users to the page they wanted, or their projects', async () => {
    startDemoSession();

    const plain = await thrownBy(redirectIfLoggedIn(new Request('http://localhost/login')));
    const withTarget = await thrownBy(
      redirectIfLoggedIn(new Request('http://localhost/login?redirectTo=%2Fnew')),
    );

    expect((plain as Response).headers.get('Location')).toBe('/projects');
    expect((withTarget as Response).headers.get('Location')).toBe('/new');
  });
});
