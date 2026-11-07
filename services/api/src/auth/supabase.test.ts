import { createLocalJWKSet, exportJWK, generateKeyPair, type JSONWebKeySet, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { memoryStorage } from '../media/storage.js';
import { useTestApp } from '../test/helpers.js';
import { personOf, verifiedClaims } from './supabase.js';

const url = 'https://project.supabase.co';
const issuer = `${url}/auth/v1`;
const ana = '6c1a1f3e-8f0e-4b9a-9b8e-2f6d1c0a7e11';

type PrivateKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

/** A key pair of the test, as Supabase signs its access tokens (ES256), and its public JWKS. */
let jwks: JSONWebKeySet;
let sign: (
  claims: Record<string, unknown>,
  options?: { issuer?: string; key?: PrivateKey; expires?: number | string },
) => Promise<string>;
let otherKey: PrivateKey;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  otherKey = (await generateKeyPair('ES256')).privateKey;
  jwks = { keys: [{ ...(await exportJWK(publicKey)), kid: 'test', alg: 'ES256', use: 'sig' }] };
  sign = (claims, options = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'ES256', kid: 'test' })
      .setIssuer(options.issuer ?? issuer)
      .setAudience('authenticated')
      .setIssuedAt()
      .setExpirationTime(options.expires ?? '1h')
      .sign(options.key ?? privateKey);
});

describe('personOf', () => {
  it('takes the id, e-mail and a name from the claims of a token', () => {
    expect(
      personOf({ sub: ana, email: ' Ana@Primer.BG ', user_metadata: { name: 'Ана Иванова' } }),
    ).toEqual({ id: ana, email: 'ana@primer.bg', name: 'Ана Иванова' });
    expect(
      personOf({ sub: ana, email: 'ana@primer.bg', user_metadata: { full_name: 'Ана' } }),
    ).toMatchObject({ name: 'Ана' });
    expect(personOf({ sub: ana, email: 'ana@primer.bg' })).toMatchObject({ name: 'ana' });
    expect(personOf({ sub: ana })).toEqual({ id: ana, email: '', name: 'Artist' });
    expect(personOf({ sub: 'not-a-uuid' })).toBeNull();
    expect(personOf({})).toBeNull();
  });
});

describe('verifiedClaims', () => {
  it("gives the claims of the project's tokens only", async () => {
    const keys = createLocalJWKSet(jwks);
    expect(await verifiedClaims(await sign({ sub: ana }), keys, issuer)).toMatchObject({
      sub: ana,
      aud: 'authenticated',
    });
    expect(
      await verifiedClaims(await sign({ sub: ana }, { key: otherKey }), keys, issuer),
    ).toBeNull();
    expect(
      await verifiedClaims(
        await sign({ sub: ana }, { issuer: 'https://x.supabase.co/auth/v1' }),
        keys,
        issuer,
      ),
    ).toBeNull();
    const expired = await sign({ sub: ana }, { expires: Math.floor(Date.now() / 1000) - 60 });
    expect(await verifiedClaims(expired, keys, issuer)).toBeNull();
    expect(await verifiedClaims('nonsense', keys, issuer)).toBeNull();
  });
});

describe('signing in with a Supabase access token', () => {
  const context = useTestApp();
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      supabase: { url, jwks },
      logger: false,
    });
    return () => app.close();
  });

  const me = (token: string) =>
    app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });

  it('knows the person of a token of the project, made on their first request', async () => {
    const token = await sign({
      sub: ana,
      email: 'ana@primer.bg',
      role: 'authenticated',
      user_metadata: { name: 'Ана Иванова' },
    });
    const first = await me(token);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ id: ana, email: 'ana@primer.bg', name: 'Ана Иванова' });
    // The same person next time, and their projects are theirs.
    expect((await me(token)).json()).toMatchObject({ id: ana });
    const made = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: 'Сайтът на Ана' },
    });
    expect(made.statusCode).toBe(201);
    const list = await app.inject({
      method: 'GET',
      url: '/api/projects',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(list.json().items).toEqual([expect.objectContaining({ name: 'Сайтът на Ана' })]);
  });

  it('never reaches an account of the old sign-in by its e-mail', async () => {
    const old = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'Стара Ана', email: 'ana@primer.bg', password: 'dobra-parola-123' },
    });
    expect(old.statusCode).toBe(201);
    const token = await sign({ sub: ana, email: 'ana@primer.bg' });
    const answer = (await me(token)).json();
    expect(answer.id).toBe(ana);
    expect(answer.id).not.toBe(old.json().id);
    expect(answer.email).toBe(`${ana}@users.invalid`);
  });

  it('turns away tokens that are not the project’s: another key, issuer or no token', async () => {
    expect((await me(await sign({ sub: ana }, { key: otherKey }))).statusCode).toBe(401);
    expect(
      (await me(await sign({ sub: ana }, { issuer: 'https://other.supabase.co/auth/v1' })))
        .statusCode,
    ).toBe(401);
    expect((await me('not-a-token')).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/auth/me' })).statusCode).toBe(401);
  });
});
