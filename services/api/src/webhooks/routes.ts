import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { webhookEvents } from '../db/schema.js';
import { errors, projectParamsSchema } from '../schemas.js';
import { createWebhook, deleteWebhook, listWebhooks } from './webhooks.js';

const eventSchema = z.enum(webhookEvents);

const webhookSchema = z
  .object({
    id: z.string(),
    url: z.string(),
    events: z.array(eventSchema),
    createdAt: z.iso.datetime(),
    secret: z
      .string()
      .optional()
      .describe(
        'Owner only. Every delivery has `X-SSB-Signature: sha256=<hex>`, the HMAC-SHA256 of ' +
          '`<X-SSB-Timestamp>.<body>` with this secret.',
      ),
  })
  .meta({ id: 'Webhook' });

const webhookListSchema = z.object({ items: z.array(webhookSchema) }).meta({ id: 'WebhookList' });

const webhookRequestSchema = z
  .object({
    url: z.string().max(2048, 'too_long'),
    events: z.array(eventSchema).min(1, 'required'),
  })
  .meta({ id: 'WebhookRequest' });

const webhookParamsSchema = projectParamsSchema.extend({ webhookId: z.string().min(1) });

const ownerOnly = errors.forbidden.describe(
  'Only the owner adds and deletes webhooks (`forbidden`).',
);

export const webhookRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/webhooks',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'listWebhooks',
        summary: 'Addresses told about events of the site',
        description: 'For editors and the owner; only the owner gets the secrets.',
        params: projectParamsSchema,
        response: {
          200: webhookListSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return listWebhooks(db, user.id, request.params.projectId);
    },
  );

  app.post(
    '/projects/:projectId/webhooks',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'createWebhook',
        summary: 'Add a webhook',
        description:
          'Owner only. The address must be public https (`fields.url: invalid` otherwise). ' +
          '`published` is sent after every publish or restore, `form-submitted` for every ' +
          'message of a contact form, as a POST of JSON: `{ id, event, createdAt, site, data }`. ' +
          'At most 10 webhooks (`too_many_webhooks`).',
        params: projectParamsSchema,
        body: webhookRequestSchema,
        response: {
          201: webhookListSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: ownerOnly,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const created = await createWebhook(db, user.id, request.params.projectId, request.body);
      return reply.code(201).send(created);
    },
  );

  app.delete(
    '/projects/:projectId/webhooks/:webhookId',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'deleteWebhook',
        summary: 'Delete a webhook',
        description: 'Owner only.',
        params: webhookParamsSchema,
        response: {
          200: webhookListSchema,
          401: errors.unauthorized,
          403: ownerOnly,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, webhookId } = request.params;
      return deleteWebhook(db, user.id, projectId, webhookId);
    },
  );
};
