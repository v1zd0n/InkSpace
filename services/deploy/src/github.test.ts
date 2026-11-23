import { describe, expect, it } from 'vitest';

import { githubAnswer, githubCall, githubFailure } from './github.js';

describe('githubCall', () => {
  it('sends the token, the API version and JSON to the API address', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const call = githubCall({
      token: 'test-token',
      apiUrl: 'https://github.test',
      fetch: (async (url: string, init: RequestInit) => {
        seen.push({ url, init });
        return Response.json({ ok: true });
      }) as unknown as typeof fetch,
    });
    await call('POST', '/user/repos', { name: 'pekarna' });
    expect(seen[0]!.url).toBe('https://github.test/user/repos');
    expect(seen[0]!.init.headers).toMatchObject({
      authorization: 'Bearer test-token',
      'x-github-api-version': '2022-11-28',
      'content-type': 'application/json',
    });
    expect(seen[0]!.init.body).toBe('{"name":"pekarna"}');
  });

  it('calls a request that never reaches GitHub "network", without the token', async () => {
    const call = githubCall({
      token: 'secret-token',
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    });
    const error = await call('GET', '/user').catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: 'network' });
    expect(String((error as Error).message)).not.toContain('secret-token');
  });

  it('needs a token', () => {
    expect(() => githubCall({ token: '' })).toThrow('token');
  });
});

describe('githubFailure and githubAnswer', () => {
  it('tell a refused token and a missing permission from other failures', async () => {
    expect(githubFailure(new Response(null, { status: 401 }), 'x').code).toBe('unauthorized');
    expect(githubFailure(new Response(null, { status: 403 }), 'x').code).toBe('forbidden');
    expect(githubFailure(new Response(null, { status: 500 }), 'x').code).toBe('host_failed');
    await expect(githubAnswer(Response.json({ a: 1 }), 'x')).resolves.toEqual({ a: 1 });
    await expect(githubAnswer(new Response(null, { status: 502 }), 'x')).rejects.toMatchObject({
      code: 'host_failed',
    });
  });
});
