import type { RateLimiter } from '@ssb/runtime';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { HttpError } from './errors.js';
import { errorSchema } from './schemas.js';

/** The answer when an address has used up its attempts (`too_many_attempts`). */
export const tooManyAttemptsSchema = errorSchema
  .extend({
    retryAfterSeconds: z.number().int().describe('How long to wait before trying again.'),
  })
  .meta({ id: 'TooManyAttempts' })
  .describe('Too many requests from this address (`too_many_attempts`).');

/**
 * Counts one request of the address against the limiter and refuses it (429, with how long
 * to wait in `Retry-After` and the body) once the address has used up its attempts. Without a
 * limiter nothing is counted (tests).
 */
export function countAttempt(
  limiter: RateLimiter | null,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (!limiter) return;
  const { allowed, retryAfterSeconds } = limiter.hit(request.ip);
  if (allowed) return;
  reply.header('retry-after', String(retryAfterSeconds));
  throw new HttpError(429, 'too_many_attempts', 'Too many attempts; try again later', {
    retryAfterSeconds,
  });
}
