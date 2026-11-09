import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { sessions, users } from '../db/schema.js';
import { createRateLimiter } from '@ssb/runtime';

import { registerUser, sessionCookies, useTestApp } from '../test/helpers.js';
import { sessionCookieName } from './sessions.js';

describe('auth', () => {
  const context = useTestApp();

  describe('POST /api/auth/register', () => {
    it('creates the account, returns the user and sets an HTTP-only session cookie', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { name: '  Мария  ', email: 'Maria@Example.com', password: 'dobra-parola' },
      });

      expect(response.statusCode).toBe(201);
      const user = response.json();
      expect(user).toEqual({ id: expect.any(String), name: 'Мария', email: 'maria@example.com' });

      const cookie = response.cookies.find((candidate) => candidate.name === sessionCookieName);
      expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
      expect(cookie?.value).toMatch(/^[\w-]{40,}$/);
    });

    it('stores an argon2 hash, never the password itself', async () => {
      const user = await registerUser(context.app, { password: 'tainata-parola' });
      const [row] = await context.db.select().from(users).where(eq(users.id, user.id));
      expect(row?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(row?.passwordHash).not.toContain('tainata-parola');
    });

    it('refuses an email that is taken, also with different capital letters', async () => {
      await registerUser(context.app, { email: 'ivan@example.com' });
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { name: 'Иван', email: 'IVAN@example.com', password: 'dobra-parola' },
      });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ code: 'email_taken' });
    });

    it('reports every invalid field with the codes the studio knows', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { name: '   ', email: 'not-an-email', password: 'short' },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        code: 'validation_failed',
        fields: { name: 'required', email: 'invalid_email', password: 'too_short' },
      });
    });

    it('reports missing and too long fields', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { name: 'а'.repeat(101), password: 'x'.repeat(201) },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        code: 'validation_failed',
        fields: { name: 'too_long', email: 'required', password: 'too_long' },
      });
    });

    it('answers a body that is not JSON with validation_failed', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/register',
        headers: { 'content-type': 'application/json' },
        payload: '{not json',
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'validation_failed' });
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with the right password, whatever the capital letters of the email', async () => {
      const user = await registerUser(context.app, {
        email: 'petar@example.com',
        password: 'petrova-parola',
      });
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: ' Petar@Example.com ', password: 'petrova-parola' },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ id: user.id, name: user.name, email: user.email });
      expect(sessionCookies(response)[sessionCookieName]).toBeTruthy();
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      await registerUser(context.app, { email: 'ana@example.com', password: 'anina-parola' });

      const wrongPassword = await context.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'ana@example.com', password: 'druga-parola' },
      });
      const unknownEmail = await context.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'nobody@example.com', password: 'anina-parola' },
      });

      for (const response of [wrongPassword, unknownEmail]) {
        expect(response.statusCode).toBe(401);
        expect(response.json()).toMatchObject({ code: 'invalid_credentials' });
        expect(response.cookies).toHaveLength(0);
      }
      expect(wrongPassword.json()).toEqual(unknownEmail.json());
    });

    it('refuses an empty password with validation_failed', async () => {
      const response = await context.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'ana@example.com', password: '' },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ fields: { password: 'required' } });
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the user of the session', async () => {
      const user = await registerUser(context.app);
      const response = await context.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        cookies: user.cookies,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ id: user.id, name: user.name, email: user.email });
    });

    it('answers 401 without a cookie', async () => {
      const response = await context.app.inject({ method: 'GET', url: '/api/auth/me' });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({ code: 'unauthorized' });
    });

    it('answers 401 with a made-up cookie', async () => {
      const response = await context.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        cookies: { [sessionCookieName]: 'made-up-token-made-up-token-made-up-token' },
      });
      expect(response.statusCode).toBe(401);
    });

    it('answers 401 when the session has expired', async () => {
      const user = await registerUser(context.app);
      await context.db.update(sessions).set({ expiresAt: sql`now() - interval '1 minute'` });
      const response = await context.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        cookies: user.cookies,
      });
      expect(response.statusCode).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('ends the session: the old cookie no longer works', async () => {
      const user = await registerUser(context.app);
      const logout = await context.app.inject({
        method: 'POST',
        url: '/api/auth/logout',
        cookies: user.cookies,
      });
      expect(logout.statusCode).toBe(204);
      const cleared = logout.cookies.find((cookie) => cookie.name === sessionCookieName);
      expect(cleared?.value).toBe('');

      const me = await context.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        cookies: user.cookies,
      });
      expect(me.statusCode).toBe(401);
    });

    it('answers 204 also without a session', async () => {
      const response = await context.app.inject({ method: 'POST', url: '/api/auth/logout' });
      expect(response.statusCode).toBe(204);
    });
  });
});

describe('auth attempts', () => {
  const context = useTestApp({
    authAttempts: createRateLimiter({ limit: 3, windowMs: 60_000 }),
    trustProxy: true,
  });

  const login = (address: string) =>
    context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { 'x-forwarded-for': address },
      payload: { email: 'ana@example.com', password: 'greshna-parola' },
    });

  it('refuses an address after its attempts are used up, and only that address', async () => {
    const register = await context.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'x-forwarded-for': '203.0.113.7' },
      payload: { name: 'Ана', email: 'ana@example.com', password: 'dobra-parola' },
    });
    expect(register.statusCode).toBe(201);
    expect((await login('203.0.113.7')).statusCode).toBe(401);
    expect((await login('203.0.113.7')).statusCode).toBe(401);

    const refused = await login('203.0.113.7');
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({
      code: 'too_many_attempts',
      message: expect.any(String),
      retryAfterSeconds: 60,
    });
    expect(refused.headers['retry-after']).toBe('60');

    // The address comes from the web server's header, so other people are not refused.
    expect((await login('198.51.100.20')).statusCode).toBe(401);
  });
});
