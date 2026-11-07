import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema } from '../schemas.js';
import { getAnalytics } from './analytics.js';

const dayVisitsSchema = z
  .object({ date: z.iso.date(), visits: z.number().int().min(0) })
  .meta({ id: 'DayVisits' });

const pageVisitsSchema = z
  .object({ path: z.string(), visits: z.number().int().min(0) })
  .meta({ id: 'PageVisits' });

export const analyticsSchema = z
  .object({
    total: z.number().int().min(0),
    days: z.array(dayVisitsSchema).describe('Every day of the period, the oldest first.'),
    pages: z.array(pageVisitsSchema).describe('The most visited pages first (at most 50).'),
  })
  .meta({ id: 'Analytics' });

const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const analyticsRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/analytics',
    {
      schema: {
        tags: ['analytics'],
        operationId: 'getAnalytics',
        summary: 'Visits per day and per page, without cookies or personal data',
        description:
          'Counted by the runtime of the published site: one visit per opened page, robots ' +
          'left out. Days are in Bulgarian time. A site that was never published has no days.',
        params: projectParamsSchema,
        querystring: analyticsQuerySchema,
        response: {
          200: analyticsSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getAnalytics(db, user.id, request.params.projectId, request.query.days);
    },
  );
};
