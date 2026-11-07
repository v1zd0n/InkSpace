import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema } from '../schemas.js';
import { createApiKey, deleteApiKey, listApiKeys } from './apiKeys.js';

const apiKeySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    createdAt: z.iso.datetime(),
    lastUsedAt: z.iso.datetime().nullable(),
    preview: z.string().describe('The last characters of the key, e.g. "…a1b2".'),
  })
  .meta({ id: 'ApiKey' });

const apiKeyListSchema = z.object({ items: z.array(apiKeySchema) }).meta({ id: 'ApiKeyList' });

const newApiKeySchema = z
  .object({
    key: z.string().describe('The whole key. The API never shows it again.'),
    items: z.array(apiKeySchema),
  })
  .meta({ id: 'NewApiKey' });

const apiKeyRequestSchema = z
  .object({ name: z.string().min(1, 'required').max(60, 'too_long') })
  .meta({ id: 'ApiKeyRequest' });

const keyParamsSchema = projectParamsSchema.extend({ keyId: z.string().min(1) });

const ownerOnly = errors.forbidden.describe('Only the owner makes and deletes keys (`forbidden`).');

export const apiKeyRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/api-keys',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'listApiKeys',
        summary: 'API keys of the site (only their last characters)',
        description: 'For editors and the owner.',
        params: projectParamsSchema,
        response: {
          200: apiKeyListSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return listApiKeys(db, user.id, request.params.projectId);
    },
  );

  app.post(
    '/projects/:projectId/api-keys',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'createApiKey',
        summary: 'A new API key; the whole key is shown only now',
        description:
          'Owner only. A program sends the key as `Authorization: Bearer ssb_…` and may then ' +
          "read (GET) this site's endpoints, under `/api/projects/{projectId}`; anything else " +
          'is 403 (`api_key_read_only`, `api_key_scope`). At most 20 keys (`too_many_keys`).',
        params: projectParamsSchema,
        body: apiKeyRequestSchema,
        response: {
          201: newApiKeySchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: ownerOnly,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const created = await createApiKey(db, user.id, request.params.projectId, request.body.name);
      return reply.code(201).send(created);
    },
  );

  app.delete(
    '/projects/:projectId/api-keys/:keyId',
    {
      schema: {
        tags: ['advanced'],
        operationId: 'deleteApiKey',
        summary: 'Delete an API key',
        description: 'Owner only. Programs using the key are refused from now on.',
        params: keyParamsSchema,
        response: {
          200: apiKeyListSchema,
          401: errors.unauthorized,
          403: ownerOnly,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, keyId } = request.params;
      return deleteApiKey(db, user.id, projectId, keyId);
    },
  );
};
