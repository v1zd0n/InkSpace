import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import {
  errors,
  pageDocumentSchema,
  pageParamsSchema,
  pageVersionListSchema,
  restoreVersionRequestSchema,
  saveOperationsRequestSchema,
  saveOperationsResultSchema,
  seoUpdateRequestSchema,
  versionConflictSchema,
  versionParamsSchema,
} from '../schemas.js';
import {
  getPage,
  listPageVersions,
  restorePageVersion,
  savePageOperations,
  savePageSeo,
} from './pages.js';

/** A batch of up to 500 operations that insert whole blocks can be larger than 1 MiB. */
const operationsBodyLimit = 5 * 1024 * 1024;

export const pageRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/pages/:pageId',
    {
      schema: {
        tags: ['pages'],
        operationId: 'getPage',
        summary: 'Load a page with its current version',
        params: pageParamsSchema,
        response: { 200: pageDocumentSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getPage(db, user.id, request.params);
    },
  );

  app.post(
    '/projects/:projectId/pages/:pageId/operations',
    {
      bodyLimit: operationsBodyLimit,
      config: { invalidBodyCode: 'invalid_operations' },
      schema: {
        tags: ['pages'],
        operationId: 'saveOperations',
        summary: 'Apply a batch of operations to a page (all or nothing)',
        description:
          'Applied in order with `applyOp` from @ssb/schema, then the page is checked with ' +
          '`validate()` and the block registry. If one operation fails, nothing is saved. ' +
          'Needs the role editor or owner.',
        params: pageParamsSchema,
        body: saveOperationsRequestSchema,
        response: {
          200: saveOperationsResultSchema,
          400: errors.validationFailed.describe(
            'An operation is invalid or does not fit the page (`invalid_operations`).',
          ),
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
      const version = await savePageOperations(
        db,
        user.id,
        request.params,
        baseVersion,
        operations,
      );
      return { version };
    },
  );

  app.put(
    '/projects/:projectId/pages/:pageId/seo',
    {
      schema: {
        tags: ['pages'],
        operationId: 'savePageSeo',
        summary: 'Change the search and sharing texts of a page',
        description:
          "Replaces the page's `seo` object (checked with `seoSchema` of @ssb/schema) and saves it " +
          'as a new version, which restoring can undo. Needs the role editor or owner.',
        params: pageParamsSchema,
        body: seoUpdateRequestSchema,
        response: {
          200: saveOperationsResultSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: versionConflictSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { baseVersion, seo } = request.body;
      return { version: await savePageSeo(db, user.id, request.params, baseVersion, seo) };
    },
  );

  app.get(
    '/projects/:projectId/pages/:pageId/versions',
    {
      schema: {
        tags: ['pages'],
        operationId: 'listPageVersions',
        summary: 'Every saved version of a page, the newest first',
        params: pageParamsSchema,
        response: { 200: pageVersionListSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listPageVersions(db, user.id, request.params) };
    },
  );

  app.post(
    '/projects/:projectId/pages/:pageId/versions/:version/restore',
    {
      schema: {
        tags: ['pages'],
        operationId: 'restorePageVersion',
        summary: 'Bring back the page of an older version, saved as a new version',
        description:
          'Applies the inverse operations of every later version, newest first. Nothing is ' +
          'deleted from the history. Needs the role editor or owner.',
        params: versionParamsSchema,
        body: restoreVersionRequestSchema,
        response: {
          200: pageDocumentSchema,
          400: errors.validationFailed.describe(
            'The page already has this version (`already_current`).',
          ),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          409: versionConflictSchema,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { version, ...address } = request.params;
      return restorePageVersion(db, user.id, address, version, request.body.baseVersion);
    },
  );
};
