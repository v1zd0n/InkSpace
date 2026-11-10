import type { RateLimiter } from '@ssb/runtime';
import { eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError, unauthorized } from '../errors.js';
import {
  errors,
  errorSchema,
  loginRequestSchema,
  registerRequestSchema,
  userSchema,
} from '../schemas.js';
import { hashPassword, verifyPassword } from './passwords.js';
import {
  createSession,
  deleteSession,
  findSessionUser,
  sessionCookieName,
  type SessionUser,
} from './sessions.js';

export interface AuthOptions {
  db: Database;
  secureCookies: boolean;
  /** Counts logins and registrations per address (the server's: 20 per 15 minutes); none: no limit. */
  attempts?: RateLimiter | null;
}

const tooManyAttemptsSchema = errorSchema
  .extend({
    retryAfterSeconds: z.number().int().describe('How long to wait before trying again.'),
  })
  .meta({ id: 'TooManyAttempts' })
  .describe('Too many logins or registrations from this address (`too_many_attempts`).');

/** People of requests that carry a valid Supabase access token (see `bearerUsers`). */
const bearerUsers = new WeakMap<FastifyRequest, SessionUser>();

/** Remembers who a request's Supabase access token is (set as each request comes in). */
export function setBearerUser(request: FastifyRequest, user: SessionUser): void {
  bearerUsers.set(request, user);
}

/**
 * The user of the request: the person of its Supabase access token (`Authorization: Bearer`),
 * else of its session cookie; 401 if there is neither or they expired.
 */
export async function requireUser(db: Database, request: FastifyRequest): Promise<SessionUser> {
  const user = await currentUser(db, request);
  if (!user) throw unauthorized();
  return user;
}

/** The user of the request like `requireUser`, or null for nobody (no or an expired session). */
export async function currentUser(
  db: Database,
  request: FastifyRequest,
): Promise<SessionUser | null> {
  const bearer = bearerUsers.get(request);
  if (bearer) return bearer;
  const token = request.cookies[sessionCookieName];
  return token ? findSessionUser(db, token) : null;
}

const publicRoute = { security: [] };

export const authRoutes: FastifyPluginAsyncZod<AuthOptions> = async (
  app,
  { db, secureCookies, attempts = null },
) => {
  /** Refuses the request once its address has used up its attempts (password guessing, spam). */
  function countAttempt(request: FastifyRequest, reply: FastifyReply): void {
    if (!attempts) return;
    const { allowed, retryAfterSeconds } = attempts.hit(request.ip);
    if (allowed) return;
    reply.header('retry-after', String(retryAfterSeconds));
    throw new HttpError(429, 'too_many_attempts', 'Too many attempts; try again later', {
      retryAfterSeconds,
    });
  }

  async function startSession(reply: FastifyReply, userId: string): Promise<void> {
    const { token, expiresAt } = await createSession(db, userId);
    reply.setCookie(sessionCookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: secureCookies,
      path: '/',
      expires: expiresAt,
    });
  }

  app.post(
    '/auth/register',
    {
      schema: {
        tags: ['auth'],
        operationId: 'register',
        summary: 'Create an account and start a session',
        ...publicRoute,
        body: registerRequestSchema,
        response: {
          201: userSchema,
          400: errors.validationFailed,
          409: errorSchema.describe('An account with this email exists (`email_taken`).'),
          429: tooManyAttemptsSchema,
        },
      },
    },
    async (request, reply) => {
      countAttempt(request, reply);
      const { name, email, password } = request.body;
      const passwordHash = await hashPassword(password);
      const [user] = await db
        .insert(users)
        .values({ name, email, passwordHash })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id, email: users.email, name: users.name });
      if (!user) throw new HttpError(409, 'email_taken', 'An account with this email exists');

      await startSession(reply, user.id);
      return reply.code(201).send(user);
    },
  );

  app.post(
    '/auth/login',
    {
      schema: {
        tags: ['auth'],
        operationId: 'login',
        summary: 'Start a session with email and password',
        ...publicRoute,
        body: loginRequestSchema,
        response: {
          200: userSchema,
          400: errors.validationFailed,
          401: errorSchema.describe('Wrong email or password (`invalid_credentials`).'),
          429: tooManyAttemptsSchema,
        },
      },
    },
    async (request, reply) => {
      countAttempt(request, reply);
      const { email, password } = request.body;
      const [user] = await db.select().from(users).where(eq(users.email, email));
      const valid = await verifyPassword(user?.passwordHash ?? null, password);
      if (!user || !valid) {
        throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
      }
      await startSession(reply, user.id);
      return { id: user.id, email: user.email, name: user.name };
    },
  );

  app.post(
    '/auth/logout',
    {
      schema: {
        tags: ['auth'],
        operationId: 'logout',
        summary: 'End the current session',
        response: { 204: z.undefined().describe('Logged out; also when there was no session.') },
      },
    },
    async (request, reply) => {
      const token = request.cookies[sessionCookieName];
      if (token) await deleteSession(db, token);
      reply.clearCookie(sessionCookieName, { path: '/' });
      return reply.code(204).send();
    },
  );

  app.get(
    '/auth/me',
    {
      schema: {
        tags: ['auth'],
        operationId: 'getCurrentUser',
        summary: 'The user of the current session',
        response: { 200: userSchema, 401: errors.unauthorized },
      },
    },
    (request) => requireUser(db, request),
  );
};
