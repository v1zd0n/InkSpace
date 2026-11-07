import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { memoryStorage } from '../media/storage.js';
import { useTestApp } from '../test/helpers.js';
import { standInClaims } from './supabase.js';

const ana = '6c1a1f3e-8f0e-4b9a-9b8e-2f6d1c0a7e11';
const hour = 3600;

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A token as the studio's stand-in Supabase makes it (apps/studio/src/supabase/token.ts). */
function standInToken(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: 'authenticated',
    role: 'authenticated',
    iat: now,
    exp: now + hour,
    ...claims,
  };
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.${Buffer.from('stand-in').toString('base64url')}`;
}

describe('standInClaims', () => {
  it('reads the claims of a signed-in person whose token has not expired', () => {
    expect(standInClaims(standInToken({ sub: ana }))).toMatchObject({ sub: ana });
  });

  it('refuses expired tokens, tokens for nobody signed in and nonsense', () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    expect(standInClaims(standInToken({ sub: ana, exp: past }))).toBeNull();
    expect(standInClaims(standInToken({ sub: ana, exp: undefined }))).toBeNull();
    expect(standInClaims(standInToken({ sub: ana, aud: 'anon' }))).toBeNull();
    expect(standInClaims('nonsense')).toBeNull();
  });
});

describe('the studio’s stand-in Supabase against the real API (development)', () => {
  const context = useTestApp();
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      supabase: 'stand-in',
      logger: false,
    });
  });
  afterAll(() => app.close());

  it('signs in the person of a stand-in token, made on their first request', async () => {
    const token = standInToken({
      sub: ana,
      email: 'ana@primer.bg',
      user_metadata: { name: 'Ана Иванова' },
    });
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ id: ana, email: 'ana@primer.bg', name: 'Ана Иванова' });

    const created = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: 'Сайтът на Ана' },
    });
    expect(created.statusCode).toBe(201);
  });

  it('does not sign in with an expired stand-in token', async () => {
    const token = standInToken({ sub: ana, exp: Math.floor(Date.now() / 1000) - 1 });
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(401);
  });

  it('is never trusted by an API that does not ask for it', async () => {
    const token = standInToken({ sub: ana });
    const me = await context.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(401);
  });
});

describe('SUPABASE_STAND_IN', () => {
  it('is off by default, on when asked, and refused in production', () => {
    const database = { DATABASE_URL: 'postgres://localhost/ssb' };
    expect(loadConfig(database).supabaseStandIn).toBe(false);
    expect(loadConfig({ ...database, SUPABASE_STAND_IN: 'true' }).supabaseStandIn).toBe(true);
    expect(() =>
      loadConfig({ ...database, SUPABASE_STAND_IN: 'true', NODE_ENV: 'production' }),
    ).toThrow(/development only/);
  });
});
