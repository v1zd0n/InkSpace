import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import type { FileStorage } from '../media/storage.js';
import { deleteProject } from '../projects/delete.js';
import { getProject } from '../projects/projects.js';
import { errors, projectSchema } from '../schemas.js';
import { listTemplates, ownTemplate, saveTemplate, siteFromTemplate } from './templates.js';

const templateSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    pageCount: z.number().int().min(0),
    createdAt: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'Template' });

const templateListSchema = z
  .object({ items: z.array(templateSchema) })
  .meta({ id: 'TemplateList' });

const nameSchema = z.string().trim().min(1, 'required').max(80, 'too_long');

const saveTemplateRequestSchema = z
  .object({
    projectId: z.uuid('invalid').describe('The site to keep as a template.'),
    name: nameSchema,
  })
  .meta({ id: 'SaveTemplateRequest' });

const templateParamsSchema = z.object({ templateId: z.uuid() });

export interface TemplateRouteOptions {
  db: Database;
  storage: FileStorage;
  /** Pictures of a deleted template that could not be removed are only logged. */
  warn: (line: string) => void;
}

/** "Моите шаблони": frozen copies of one's sites to start new sites from. */
export const templateRoutes: FastifyPluginAsyncZod<TemplateRouteOptions> = async (
  app,
  { db, storage, warn },
) => {
  app.get(
    '/templates',
    {
      schema: {
        tags: ['templates'],
        operationId: 'listTemplates',
        summary: "The user's own templates, the newest first",
        response: { 200: templateListSchema, 401: errors.unauthorized },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listTemplates(db, user.id) };
    },
  );

  app.post(
    '/templates',
    {
      schema: {
        tags: ['templates'],
        operationId: 'saveTemplate',
        summary: 'Keep a copy of a site as a template',
        description:
          'A frozen copy: pages, pictures, theme and modules (posts as drafts). Later changes to the site do not change it. Needs the role editor or owner of the site.',
        body: saveTemplateRequestSchema,
        response: {
          201: templateSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId, name } = request.body;
      return reply.code(201).send(await saveTemplate(db, storage, user.id, projectId, name));
    },
  );

  app.post(
    '/templates/:templateId/sites',
    {
      schema: {
        tags: ['templates'],
        operationId: 'createSiteFromTemplate',
        summary: 'A new site from one of the templates',
        params: templateParamsSchema,
        body: z.object({ name: nameSchema }).meta({ id: 'SiteFromTemplateRequest' }),
        response: {
          201: projectSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const projectId = await siteFromTemplate(
        db,
        storage,
        user.id,
        request.params.templateId,
        request.body.name,
      );
      return reply.code(201).send(await getProject(db, user.id, projectId));
    },
  );

  app.delete(
    '/templates/:templateId',
    {
      schema: {
        tags: ['templates'],
        operationId: 'deleteTemplate',
        summary: 'Delete one of the templates',
        description: 'The sites made from it stay as they are.',
        params: templateParamsSchema,
        response: {
          204: z.undefined().describe('Deleted.'),
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { templateId } = request.params;
      await ownTemplate(db, user.id, templateId);
      // A template is never online, so there is no site to take down.
      await deleteProject({ db, storage, publisher: null, warn }, user.id, templateId);
      return reply.code(204).send();
    },
  );
};
