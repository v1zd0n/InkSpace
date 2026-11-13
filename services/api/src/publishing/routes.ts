import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import { HttpError } from '../errors.js';
import type { NotifyWebhooks } from '../webhooks/webhooks.js';
import { errorSchema, errors, projectParamsSchema, timestamp } from '../schemas.js';
import { exportProject } from './export.js';
import {
  listPublications,
  type PublishDeps,
  publishProject,
  restorePublication,
} from './publish.js';

export const publishResultSchema = z
  .object({ publishedAt: timestamp, url: z.string() })
  .meta({ id: 'PublishResult' });

export const publicationSchema = z
  .object({
    id: z.string(),
    publishedAt: timestamp,
    url: z.string(),
    current: z.boolean().describe('The publication that is online now.'),
  })
  .meta({ id: 'Publication' });

export const publicationListSchema = z
  .object({ items: z.array(publicationSchema) })
  .meta({ id: 'PublicationList' });

const publicationParamsSchema = projectParamsSchema.extend({ publicationId: z.string().min(1) });

const publishErrors = {
  400: errorSchema.describe('The site cannot be built (`invalid_site`, with `issues`).'),
  401: errors.unauthorized,
  403: errors.forbidden,
  404: errors.notFound,
  502: errorSchema.describe('The site was built but could not be put online (`publish_failed`).'),
  503: errorSchema.describe('Publishing is not set up on this server (`publishing_unavailable`).'),
};

const unavailable = () =>
  new HttpError(503, 'publishing_unavailable', 'Publishing is not set up on this server');

export type PublishingRouteOptions = Omit<PublishDeps, 'publisher'> & {
  /** Where sites go; null when publishing is not set up (the endpoints answer 503). */
  publisher: PublishDeps['publisher'] | null;
  /** Tells the site's webhooks that it was published. */
  notify?: NotifyWebhooks;
};

export const publishingRoutes: FastifyPluginAsyncZod<PublishingRouteOptions> = async (
  app,
  { db, storage, publisher, runtimeUrl = null, notify },
) => {
  const deps = () => {
    if (!publisher) throw unavailable();
    return { db, storage, publisher, runtimeUrl };
  };

  app.post(
    '/projects/:projectId/publish',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'publishProject',
        summary: 'Build the site and put it online at its address',
        params: projectParamsSchema,
        response: { 200: publishResultSchema, ...publishErrors },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      const result = await publishProject(deps(), user.id, projectId);
      void notify?.(projectId, 'published', result);
      return result;
    },
  );

  app.get(
    '/projects/:projectId/export',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'exportSite',
        summary: 'Download the site as a ZIP',
        description:
          'The site as it is now, built as it would go online, in one ZIP to host anywhere. Nothing goes online. Needs the role editor or owner; works without publishing set up.',
        params: projectParamsSchema,
        response: {
          400: publishErrors[400],
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const download = await exportProject(
        { db, storage, runtimeUrl },
        user.id,
        request.params.projectId,
      );
      // The name is made of letters, digits, "_" and "-" only, so it needs no quoting rules.
      // Fastify sends a Buffer as it is, past the JSON schemas of the answers (all errors here).
      const zip = Buffer.from(download.bytes) as unknown as never;
      return reply
        .header('content-type', 'application/zip')
        .header('content-disposition', `attachment; filename="${download.fileName}"`)
        .header('cache-control', 'no-store')
        .send(zip);
    },
  );

  app.get(
    '/projects/:projectId/publications',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'listPublications',
        summary: 'Earlier publications, newest first',
        params: projectParamsSchema,
        response: {
          200: publicationListSchema,
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listPublications(db, user.id, request.params.projectId) };
    },
  );

  app.post(
    '/projects/:projectId/publications/:publicationId/restore',
    {
      schema: {
        tags: ['publishing'],
        operationId: 'restorePublication',
        summary: 'Put an earlier publication online again',
        params: publicationParamsSchema,
        response: { 200: publishResultSchema, ...publishErrors },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, publicationId } = request.params;
      const result = await restorePublication(deps(), user.id, projectId, publicationId);
      void notify?.(projectId, 'published', result);
      return result;
    },
  );
};
