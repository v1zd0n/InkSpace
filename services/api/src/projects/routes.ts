import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import {
  createProjectRequestSchema,
  errors,
  projectListSchema,
  projectParamsSchema,
  projectSchema,
  saveOperationsResultSchema,
  saveSiteOperationsRequestSchema,
  siteSchema,
  versionConflictSchema,
} from '../schemas.js';
import { getSiteIcon, saveSiteIcon } from './icon.js';
import { markProject } from './marks.js';
import {
  createProject,
  getProject,
  getSite,
  listProjects,
  saveSiteOperations,
} from './projects.js';

const siteIconSchema = z
  .object({
    icon: z
      .string()
      .min(1, 'required')
      .max(200, 'too_long')
      .nullable()
      .describe(
        "The file name of one of the project's pictures (/media/<icon>); null: an icon made from the site's name.",
      ),
  })
  .meta({ id: 'SiteIcon' });

const projectMarksSchema = z
  .object({
    favourite: z.boolean().optional(),
    archived: z.boolean().optional(),
  })
  .meta({ id: 'ProjectMarks' });

export const projectRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.patch(
    '/projects/:projectId/mark',
    {
      schema: {
        tags: ['projects'],
        operationId: 'markProject',
        summary: 'Mark a project as a favourite, or put it away in the archive',
        description:
          'Marks of the current user alone: other members keep their own. Archiving deletes nothing and takes nothing offline. Any role.',
        params: projectParamsSchema,
        body: projectMarksSchema,
        response: {
          200: projectSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return markProject(db, user.id, request.params.projectId, request.body);
    },
  );

  app.get(
    '/projects/:projectId/icon',
    {
      schema: {
        tags: ['projects'],
        operationId: 'getSiteIcon',
        summary: 'The icon of the published site',
        params: projectParamsSchema,
        response: { 200: siteIconSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getSiteIcon(db, user.id, request.params.projectId);
    },
  );

  app.put(
    '/projects/:projectId/icon',
    {
      schema: {
        tags: ['projects'],
        operationId: 'saveSiteIcon',
        summary: 'Choose the icon of the published site',
        description:
          'A picture of the project, or null for the icon made from the name. Shown from the next publish on. Needs the role editor or owner.',
        params: projectParamsSchema,
        body: siteIconSchema,
        response: {
          200: siteIconSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return saveSiteIcon(db, user.id, request.params.projectId, request.body);
    },
  );

  app.get(
    '/projects',
    {
      schema: {
        tags: ['projects'],
        operationId: 'listProjects',
        summary: 'Projects the current user is a member of, the last changed first',
        response: { 200: projectListSchema, 401: errors.unauthorized },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listProjects(db, user.id) };
    },
  );

  app.post(
    '/projects',
    {
      schema: {
        tags: ['projects'],
        operationId: 'createProject',
        summary: 'Create a project with an empty home page; the creator becomes its owner',
        body: createProjectRequestSchema,
        response: { 201: projectSchema, 400: errors.validationFailed, 401: errors.unauthorized },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const project = await createProject(db, user.id, { name: request.body.name });
      return reply.code(201).send(project);
    },
  );

  app.get(
    '/projects/:projectId',
    {
      schema: {
        tags: ['projects'],
        operationId: 'getProject',
        summary: 'One project of the current user',
        params: projectParamsSchema,
        response: { 200: projectSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getProject(db, user.id, request.params.projectId);
    },
  );

  app.get(
    '/projects/:projectId/site',
    {
      schema: {
        tags: ['projects'],
        operationId: 'getSite',
        summary: 'Settings, design tokens and the list of pages of a project',
        params: projectParamsSchema,
        response: { 200: siteSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getSite(db, user.id, request.params.projectId);
    },
  );

  app.post(
    '/projects/:projectId/site/operations',
    {
      config: { invalidBodyCode: 'invalid_operations' },
      schema: {
        tags: ['projects'],
        operationId: 'saveSiteOperations',
        summary: 'Apply a batch of site operations, e.g. design token changes (all or nothing)',
        description:
          'Applied in order with `applySiteOp` from @ssb/schema. If one fails, nothing is saved. ' +
          'Needs the role editor or owner.',
        params: projectParamsSchema,
        body: saveSiteOperationsRequestSchema,
        response: {
          200: saveOperationsResultSchema,
          400: errors.validationFailed.describe('An operation is invalid (`invalid_operations`).'),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: versionConflictSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { baseVersion, operations } = request.body;
      const version = await saveSiteOperations(
        db,
        user.id,
        request.params.projectId,
        baseVersion,
        operations,
      );
      return { version };
    },
  );
};
