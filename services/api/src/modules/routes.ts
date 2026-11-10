import type { ModuleRegistry } from '@ssb/runtime';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema } from '../schemas.js';
import { catalogLanguage, listModules, setModule } from './modules.js';

const featureModuleSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    enabled: z.boolean(),
  })
  .meta({ id: 'FeatureModule' });

const moduleListSchema = z
  .object({ items: z.array(featureModuleSchema) })
  .meta({ id: 'ModuleList' });

const moduleChangeSchema = z.object({ enabled: z.boolean() }).meta({ id: 'ModuleChange' });

const moduleParamsSchema = projectParamsSchema.extend({ moduleId: z.string().min(1) });

export const moduleRoutes: FastifyPluginAsyncZod<{
  db: Database;
  registry: ModuleRegistry;
}> = async (app, { db, registry }) => {
  app.get(
    '/projects/:projectId/modules',
    {
      schema: {
        tags: ['modules'],
        operationId: 'listModules',
        summary: 'Feature modules the site can use, and which are on',
        description:
          'For everybody on the team. Names in English with `Accept-Language: en`, else in ' +
          'Bulgarian.',
        params: projectParamsSchema,
        response: { 200: moduleListSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const language = catalogLanguage(request.headers['accept-language']);
      return listModules(db, registry, user.id, request.params.projectId, language);
    },
  );

  app.patch(
    '/projects/:projectId/modules/:moduleId',
    {
      schema: {
        tags: ['modules'],
        operationId: 'setModule',
        summary: 'Turn a feature module on or off',
        description:
          'Owner only. The runtime follows at once (a module that is off answers 404 to ' +
          'visitors); what is built into the pages, like the visit counter, changes with the ' +
          'next publish.',
        params: moduleParamsSchema,
        body: moduleChangeSchema,
        response: {
          200: moduleListSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, moduleId } = request.params;
      const language = catalogLanguage(request.headers['accept-language']);
      return setModule(db, registry, user.id, projectId, moduleId, request.body.enabled, language);
    },
  );
};
