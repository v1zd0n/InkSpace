import { createRateLimiter } from '@ssb/runtime';
import type { FastifyPluginAsync } from 'fastify';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../errors.js';

/** The browser receives a short-lived Speech token. The subscription key stays on the API. */
export const speechRoutes: FastifyPluginAsync<{
  db: Database;
  settings?: { key: string; region: string } | undefined;
}> = async (app, { db, settings }) => {
  const limit = createRateLimiter({ limit: 12, windowMs: 60_000 });
  let shared: { expiresAt: number; response: Promise<string> } | undefined;
  app.post('/speech/token', async (request, reply) => {
    const user = await requireUser(db, request);
    if (!settings || !/^[a-z0-9]+$/.test(settings.region)) {
      throw new HttpError(503, 'speech_unavailable', 'Cloud speech is not configured');
    }
    if (!limit.hit(user.id).allowed) throw new HttpError(429, 'rate_limited', 'Try again shortly');
    if (!shared || shared.expiresAt <= Date.now()) {
      const current = {
        expiresAt: Date.now() + 7 * 60_000,
        response: fetch(
          `https://${settings.region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`,
          {
            method: 'POST',
            headers: { 'Ocp-Apim-Subscription-Key': settings.key },
            signal: AbortSignal.timeout(8_000),
          },
        ).then(async (response) => {
          if (!response.ok) throw new Error('Token unavailable');
          return response.text();
        }),
      };
      shared = current;
      void current.response.catch(() => {
        if (shared === current) shared = undefined;
      });
    }
    try {
      const { expiresAt, response } = shared;
      return reply.header('cache-control', 'no-store').send({
        token: await response,
        region: settings.region,
        expiresAt,
      });
    } catch {
      throw new HttpError(503, 'speech_unavailable', 'Cloud speech is temporarily unavailable');
    }
  });
};
