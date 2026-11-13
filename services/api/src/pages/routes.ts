import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import {
  changePageRequestSchema,
  createPageRequestSchema,
  errors,
  pageDocumentSchema,
  pageListSchema,
  pageParamsSchema,
  pageVersionListSchema,
  projectParamsSchema,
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
import { changeSitePage, createSitePage, deleteSitePage } from './sitePages.js';

/** A batch of up to 500 operations that insert whole blocks can be larger than 1 MiB. */
const operationsBodyLimit = 5 * 1024 * 1024;

export const pageRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.post(
    '/projects/:projectId/pages',
    {
      schema: {
        tags: ['pages'],
        operationId: 'createPage',
        summary: 'Add a page to the site, joined to the others by the menu',
        description:
          'The address comes from the title ("За нас" → `za-nas`, with `-2`… when taken). The ' +
          "page takes the home page's menu and footer and a first section with its title; then " +
          'the menu of every page lists every page (a saved version of each page that changes). ' +
          'A site has at most 30 pages. Needs the role editor or owner.',
        params: projectParamsSchema,
        body: createPageRequestSchema,
        response: {
          201: pageDocumentSchema,
          400: errors.validationFailed.describe(
            'No title, or the site has 30 pages already (`too_many_pages`).',
          ),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const created = await createSitePage(
        db,
        user.id,
        request.params.projectId,
        request.body.title,
        request.body.copyOf,
      );
      return reply.code(201).send(created);
    },
  );

  app.patch(
    '/projects/:projectId/pages/:pageId',
    {
      schema: {
        tags: ['pages'],
        operationId: 'changePage',
        summary: 'Rename a page or move it in the order of the pages; every menu follows',
        description:
          'A new title gives a new address (the home page keeps `/`), saved as a new version. ' +
          'A new position moves the page in the page list (the home page stays first). Then ' +
          "every page's menu lists the pages as they are now. Needs the role editor or owner.",
        params: pageParamsSchema,
        body: changePageRequestSchema,
        response: {
          200: pageListSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, pageId } = request.params;
      return { pages: await changeSitePage(db, user.id, projectId, pageId, request.body) };
    },
  );

  app.delete(
    '/projects/:projectId/pages/:pageId',
    {
      schema: {
        tags: ['pages'],
        operationId: 'deletePage',
        summary: 'Delete a page with its versions; its link leaves every menu',
        description:
          'The home page cannot be deleted (`home_page`). Needs the role editor or owner.',
        params: pageParamsSchema,
        response: {
          204: z.null().describe('Deleted.'),
          400: errors.validationFailed.describe('The page is the home page (`home_page`).'),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId, pageId } = request.params;
      await deleteSitePage(db, user.id, projectId, pageId);
      return reply.code(204).send(null);
    },
  );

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
