import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineModule } from '../modules/define.js';
import { createModuleRegistry } from '../modules/registry.js';
import { memoryModuleStore } from '../modules/store.js';
import { createRateLimiter } from './rate-limit.js';
import { buildRuntime } from './server.js';
import { createSiteKey, isSiteKey, memorySiteDirectory, type RuntimeSite } from './sites.js';
import { fakeTurnstile, TURNSTILE_TEST_TOKEN } from './turnstile.js';

const notes = defineModule({
  id: 'notes',
  labels: {
    bg: { name: 'Бележки', description: 'Бележки.' },
    en: { name: 'Notes', description: 'Notes.' },
  },
  blocks: [],
  settings: z.object({}),
  defaultSettings: {},
  routes: (r) => [
    r.post('/send', z.object({ text: z.string().min(1) }), async ({ body }, ctx) => {
      await ctx.store.insert('notes', body);
      return { status: 201, body: { ok: true } };
    }),
    r.get('/count', async (_request, ctx) => ({
      status: 200,
      body: { count: await ctx.store.count('notes') },
    })),
  ],
  manage: (r) => [
    r.get('/export', async ({ query }) => ({
      status: 200,
      body: `a,b\r\n${query.x ?? ''}\r\n`,
      headers: { 'content-type': 'text/csv; charset=utf-8' },
    })),
  ],
  panel: { load: async (ctx) => ({ notes: await ctx.store.count('notes') }) },
});

const key = createSiteKey();
const site: RuntimeSite = {
  siteId: 'site-1',
  key,
  origins: ['https://pekarna.example.bg'],
  turnstile: false,
  modules: { notes: { enabled: true, settings: {} } },
};

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function setup(options: { site?: Partial<RuntimeSite>; limit?: number } = {}) {
  let now = 0;
  const store = memoryModuleStore();
  app = await buildRuntime({
    registry: createModuleRegistry([notes]),
    store,
    sites: memorySiteDirectory([{ ...site, ...options.site }]),
    turnstile: fakeTurnstile(),
    rateLimit: createRateLimiter({ limit: options.limit ?? 100, windowMs: 60_000, now: () => now }),
    manageToken: 'test-manage-token',
    logger: false,
  });
  return {
    app,
    store,
    later: (ms: number) => {
      now += ms;
    },
  };
}

const origin = 'https://pekarna.example.bg';
const send = (body: object, headers: Record<string, string> = { origin }) =>
  app!.inject({ method: 'POST', url: `/sites/${key}/m/notes/send`, headers, payload: body });

describe('site keys', () => {
  it('makes public site keys that cannot be guessed', () => {
    const one = createSiteKey();
    expect(one).toMatch(/^site_[A-Za-z0-9_-]{22}$/);
    expect(createSiteKey()).not.toBe(one);
    expect(isSiteKey(one)).toBe(true);
    expect(isSiteKey('site_short')).toBe(false);
  });

  it('runs a module endpoint for a known key', async () => {
    await setup();
    expect((await send({ text: 'Здравейте' })).statusCode).toBe(201);
    const count = await app!.inject({ url: `/sites/${key}/m/notes/count`, headers: { origin } });
    expect(count.json()).toEqual({ count: 1 });
  });

  it('answers 404 for an unknown key, module or path', async () => {
    await setup();
    expect((await app!.inject({ url: `/sites/${createSiteKey()}/m/notes/count` })).statusCode).toBe(
      404,
    );
    expect((await app!.inject({ url: `/sites/nonsense/m/notes/count` })).statusCode).toBe(404);
    expect((await app!.inject({ url: `/sites/${key}/m/other/count` })).statusCode).toBe(404);
    expect((await app!.inject({ url: `/sites/${key}/m/notes/nope` })).statusCode).toBe(404);
  });

  it('passes 400 from the module when the body does not fit', async () => {
    await setup();
    const answer = await send({ text: '' });
    expect(answer.statusCode).toBe(400);
    expect(answer.json()).toMatchObject({
      code: 'validation_failed',
      fields: { text: 'too_small' },
    });
  });

  it('accepts a plain HTML form post (no JavaScript on the site)', async () => {
    const { store } = await setup();
    const answer = await app!.inject({
      method: 'POST',
      url: `/sites/${key}/m/notes/send`,
      headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'text=%D0%97%D0%B4%D1%80%D0%B0%D0%B2%D0%B5%D0%B9',
    });
    expect(answer.statusCode).toBe(201);
    const saved = await store.forModule('site-1', 'notes').list('notes');
    expect(saved[0]!.data).toEqual({ text: 'Здравей' });
  });

  const formPost = (payload: string, referer?: string) =>
    app!.inject({
      method: 'POST',
      url: `/sites/${key}/m/notes/send`,
      headers: {
        origin,
        'content-type': 'application/x-www-form-urlencoded',
        ...(referer && { referer }),
      },
      payload,
    });

  it('answers a plain form post with a page that says it was sent and links back', async () => {
    await setup();
    const answer = await formPost('text=a', `${origin}/kontakti/`);
    expect(answer.headers['content-type']).toMatch(/^text\/html/);
    expect(answer.body).toContain('<html lang="bg">');
    expect(answer.body).toContain('<h1>Благодарим! Съобщението ви е изпратено.</h1>');
    expect(answer.body).toContain(`href="${origin}/kontakti/"`);
  });

  it('says what went wrong on the page, in the site’s language, and never links elsewhere', async () => {
    await setup({ site: { language: 'en' } });
    const answer = await formPost('text=', 'https://evil.example/');
    expect(answer.statusCode).toBe(400);
    expect(answer.body).toContain('<html lang="en">');
    expect(answer.body).toContain('check the fields');
    expect(answer.body).toContain(`href="${origin}/"`);
    expect(answer.body).not.toContain('evil.example');
  });

  it('still answers JSON to calls from JavaScript', async () => {
    await setup();
    expect((await send({ text: 'a' })).json()).toEqual({ ok: true });
  });
});

describe('CORS', () => {
  it('lets the site’s own address call its endpoints', async () => {
    await setup();
    const answer = await send({ text: 'a' });
    expect(answer.headers['access-control-allow-origin']).toBe(origin);
    expect(answer.headers.vary).toContain('Origin');
  });

  it('answers the browser’s preflight for the site’s address only', async () => {
    await setup();
    const preflight = (from: string) =>
      app!.inject({
        method: 'OPTIONS',
        url: `/sites/${key}/m/notes/send`,
        headers: {
          origin: from,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      });
    const ok = await preflight(origin);
    expect(ok.statusCode).toBe(204);
    expect(ok.headers['access-control-allow-origin']).toBe(origin);
    expect(ok.headers['access-control-allow-methods']).toContain('POST');
    expect(ok.headers['access-control-allow-headers']).toContain('content-type');
    expect((await preflight('https://evil.example')).statusCode).toBe(403);
  });

  it('refuses requests from other sites’ pages', async () => {
    const { store } = await setup();
    const answer = await send({ text: 'a' }, { origin: 'https://evil.example' });
    expect(answer.statusCode).toBe(403);
    expect(answer.json()).toEqual({ code: 'origin_not_allowed' });
    expect(answer.headers['access-control-allow-origin']).toBeUndefined();
    expect(await store.forModule('site-1', 'notes').count('notes')).toBe(0);
  });
});

describe('rate limiting', () => {
  it('answers 429 with Retry-After over the limit, per address and site, and lets through later', async () => {
    const { later } = await setup({ limit: 2 });
    expect((await send({ text: 'a' })).statusCode).toBe(201);
    expect((await send({ text: 'b' })).statusCode).toBe(201);
    const limited = await send({ text: 'c' });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ code: 'rate_limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    later(60_000);
    expect((await send({ text: 'd' })).statusCode).toBe(201);
  });

  it('counts each address separately', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now });
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('a')).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.hit('b').allowed).toBe(true);
    now = 1000;
    expect(limiter.hit('a').allowed).toBe(true);
  });
});

describe('spam protection', () => {
  it('pretends to accept a filled honeypot but saves nothing', async () => {
    const { store } = await setup();
    const answer = await send({ text: 'buy now', website: 'http://spam.example' });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ ok: true });
    expect(await store.forModule('site-1', 'notes').count('notes')).toBe(0);
  });

  it('never passes the honeypot or the Turnstile token on to the module', async () => {
    const { store } = await setup({ site: { turnstile: true } });
    await send({ text: 'a', website: '', 'cf-turnstile-response': TURNSTILE_TEST_TOKEN });
    const saved = await store.forModule('site-1', 'notes').list('notes');
    expect(saved[0]!.data).toEqual({ text: 'a' });
  });

  it('needs a valid Turnstile token when the site has Turnstile on', async () => {
    await setup({ site: { turnstile: true } });
    const missing = await send({ text: 'a' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toEqual({ code: 'spam_check_failed' });
    expect((await send({ text: 'a', 'cf-turnstile-response': 'wrong' })).statusCode).toBe(400);
    expect(
      (await send({ text: 'a', 'cf-turnstile-response': TURNSTILE_TEST_TOKEN })).statusCode,
    ).toBe(201);
  });

  it('does not ask for Turnstile on reads', async () => {
    await setup({ site: { turnstile: true } });
    const answer = await app!.inject({ url: `/sites/${key}/m/notes/count`, headers: { origin } });
    expect(answer.statusCode).toBe(200);
  });
});

describe('management endpoints (for the API only)', () => {
  const manage = (url: string, token = 'test-manage-token') =>
    app!.inject({ url, headers: { authorization: `Bearer ${token}` } });

  it('runs a module owner endpoint by site id, with its own headers and a text body', async () => {
    await setup();
    const answer = await manage('/manage/sites/site-1/m/notes/export?x=1');
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(answer.body).toBe('a,b\r\n1\r\n');
  });

  it('gives the module list and the panel data', async () => {
    await setup();
    await send({ text: 'a' });
    expect((await manage('/manage/sites/site-1/modules?language=en')).json()).toEqual({
      items: [{ id: 'notes', name: 'Notes', description: 'Notes.', enabled: true }],
    });
    expect((await manage('/manage/sites/site-1/panels/notes')).json()).toEqual({ notes: 1 });
    expect((await manage('/manage/sites/site-1/panels/other')).statusCode).toBe(404);
  });

  it('needs the service token, and owner endpoints are not public', async () => {
    await setup();
    expect((await manage('/manage/sites/site-1/m/notes/export', 'wrong')).statusCode).toBe(401);
    expect((await app!.inject({ url: '/manage/sites/site-1/modules' })).statusCode).toBe(401);
    expect((await manage('/manage/sites/nope/modules')).statusCode).toBe(404);
    expect((await app!.inject({ url: `/sites/${key}/m/notes/export` })).statusCode).toBe(404);
  });
});

describe('health', () => {
  it('answers ok', async () => {
    await setup();
    expect((await app!.inject({ url: '/health' })).json()).toEqual({ status: 'ok' });
  });
});
