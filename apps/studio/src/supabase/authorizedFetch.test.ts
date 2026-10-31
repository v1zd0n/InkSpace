import { describe, expect, it, vi } from 'vitest';

import { authorizedFetch } from './authorizedFetch';

const origin = 'http://localhost:5173';

describe('authorizedFetch', () => {
  it('signs requests to the API with the session, body and all', async () => {
    const network = vi.fn<typeof fetch>(() => Promise.resolve(new Response('ok')));
    const fetcher = authorizedFetch(network, () => Promise.resolve('token-1'), origin);

    await fetcher(`${origin}/api/projects`, { method: 'POST', body: '{"name":"Блог"}' });

    const sent = network.mock.calls[0]?.[0] as Request;
    expect(sent.headers.get('authorization')).toBe('Bearer token-1');
    expect(sent.method).toBe('POST');
    expect(await sent.text()).toBe('{"name":"Блог"}');
  });

  it('leaves other requests, requests that say who sends them, and the signed out alone', async () => {
    const network = vi.fn<typeof fetch>(() => Promise.resolve(new Response('ok')));
    const token = vi.fn(() => Promise.resolve<string | null>('token-1'));
    const fetcher = authorizedFetch(network, token, origin);

    await fetcher('https://project.supabase.co/rest/v1/rpc/my_profile');
    await fetcher(`${origin}/api/projects`, { headers: { authorization: 'Bearer other' } });
    expect(token).not.toHaveBeenCalled();
    expect((network.mock.calls[1]?.[0] as Request).headers.get('authorization')).toBe(
      'Bearer other',
    );

    const signedOut = authorizedFetch(network, () => Promise.resolve(null), origin);
    await signedOut(`${origin}/api/projects`);
    expect((network.mock.calls[2]?.[0] as Request).headers.has('authorization')).toBe(false);
  });
});
