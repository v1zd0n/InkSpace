import { describe, expect, it } from 'vitest';

import { cloudflareTurnstile, fakeTurnstile, TURNSTILE_TEST_TOKEN } from './turnstile.js';

describe('fakeTurnstile', () => {
  it('accepts only the test token', async () => {
    const turnstile = fakeTurnstile();
    expect(await turnstile.verify(TURNSTILE_TEST_TOKEN, '1.2.3.4')).toBe(true);
    expect(await turnstile.verify('anything else', '1.2.3.4')).toBe(false);
    expect(await turnstile.verify('', '1.2.3.4')).toBe(false);
  });
});

describe('cloudflareTurnstile', () => {
  it('asks Cloudflare’s siteverify with the secret, the token and the address', async () => {
    const calls: { url: string; body: URLSearchParams }[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body as URLSearchParams });
      const token = (init.body as URLSearchParams).get('response');
      return Response.json({ success: token === 'good' });
    }) as unknown as typeof globalThis.fetch;
    const turnstile = cloudflareTurnstile({ secret: 'test-secret', fetch });
    expect(await turnstile.verify('good', '1.2.3.4')).toBe(true);
    expect(await turnstile.verify('bad', '1.2.3.4')).toBe(false);
    expect(calls[0]!.url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(Object.fromEntries(calls[0]!.body)).toEqual({
      secret: 'test-secret',
      response: 'good',
      remoteip: '1.2.3.4',
    });
  });

  it('treats a failed call as a failed check, and sends nothing without a token', async () => {
    let called = 0;
    const fetch = (async () => {
      called++;
      throw new Error('offline');
    }) as unknown as typeof globalThis.fetch;
    const turnstile = cloudflareTurnstile({ secret: 's', fetch });
    expect(await turnstile.verify('x', '1.2.3.4')).toBe(false);
    expect(await turnstile.verify('', '1.2.3.4')).toBe(false);
    expect(called).toBe(1);
  });

  it('needs a secret', () => {
    expect(() => cloudflareTurnstile({ secret: '' })).toThrow(/secret/);
  });
});
