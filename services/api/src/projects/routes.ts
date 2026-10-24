import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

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
import {
  createProject,
  getProject,
  getSite,
  listProjects,
  saveSiteOperations,
} from './projects.js';

export const projectRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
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
