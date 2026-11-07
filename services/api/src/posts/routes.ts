import { type PostBody, postStatuses } from '@ssb/content';
import type { FastifyBaseLogger } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema, versionConflictSchema } from '../schemas.js';
import {
  createPost,
  deletePost,
  getPost,
  listPosts,
  publishPost,
  savePost,
  unpublishPost,
} from './posts.js';

/**
 * The shape of a post's text in the OpenAPI document. The full check (every node, how deep it
 * nests) is `postBodySchema` of @ssb/content, in posts.ts.
 */
const postBodySchema = z
  .looseObject({
    type: z.literal('doc'),
    content: z.array(z.looseObject({ type: z.string() })).optional(),
  })
  .describe('The text: a ProseMirror document, as the studio editor writes it.')
  .meta({ id: 'PostBody' });

/** The same schema, typed as the text the API answers with (`PostBody` of @ssb/content). */
const postBodyAnswerSchema = postBodySchema as unknown as z.ZodType<PostBody>;

const dateTime = z.iso.datetime({ offset: true });

const postSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    slug: z.string().describe("The post's address on the site, after /blog/."),
    status: z.enum(postStatuses),
    categories: z.array(z.string()),
    publishAt: dateTime.nullable(),
    publishedAt: dateTime.nullable(),
    updatedAt: dateTime,
  })
  .meta({ id: 'PostSummary' });

const postSchema = postSummarySchema
  .extend({
    body: postBodyAnswerSchema,
    excerpt: z.string(),
    version: z.number().int().min(0),
    createdAt: dateTime,
  })
  .meta({ id: 'Post' });

const postInputSchema = z
  .object({
    title: z.string().min(1, 'required').max(200, 'too_long'),
    slug: z
      .string()
      .max(80, 'too_long')
      .regex(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/)
      .optional()
      .describe('Made from the title when left out or empty.'),
    body: postBodySchema,
    excerpt: z.string().max(300, 'too_long').optional(),
    categories: z.array(z.string().max(40, 'too_long')).max(10),
  })
  .meta({ id: 'PostFields' });

const postUpdateSchema = postInputSchema
  .extend({ baseVersion: z.number().int().min(0) })
  .meta({ id: 'PostUpdate' });

const publishPostRequestSchema = z
  .object({
    at: dateTime.nullable().optional().describe('When to publish; null or a past time is now.'),
  })
  .meta({ id: 'PublishPostRequest' });

const postParamsSchema = projectParamsSchema.extend({ postId: z.string().min(1) });

interface PostOptions {
  db: Database;
  /**
   * Builds the site that is online again with its current posts (publishing's `refreshSite`);
   * nothing happens when the site is not online. Without publishing, null.
   */
  refreshSite: ((projectId: string) => Promise<void>) | null;
}

/** The blog's posts (B19). Viewers may read them; editors and owners write and publish them. */
export const postRoutes: FastifyPluginAsyncZod<PostOptions> = async (app, { db, refreshSite }) => {
  /**
   * After a post went online or offline, the site that is online shows it at once. If that
   * fails the post is still saved, and it appears with the next publish.
   */
  const refresh = async (projectId: string, log: FastifyBaseLogger) => {
    try {
      await refreshSite?.(projectId);
    } catch (error) {
      log.error({ err: error, projectId }, 'the site could not be built again after a post change');
    }
  };

  app.get(
    '/projects/:projectId/posts',
    {
      schema: {
        tags: ['blog'],
        operationId: 'listPosts',
        summary: "The posts of the site's blog, the most recently changed first",
        params: projectParamsSchema,
        response: {
          200: z.object({ items: z.array(postSummarySchema) }).meta({ id: 'PostList' }),
          401: errors.unauthorized,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return { items: await listPosts(db, user.id, request.params.projectId) };
    },
  );

  app.post(
    '/projects/:projectId/posts',
    {
      schema: {
        tags: ['blog'],
        operationId: 'createPost',
        summary: 'Start a new post, as a draft',
        params: projectParamsSchema,
        body: postInputSchema,
        response: {
          201: postSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const post = await createPost(db, user.id, request.params.projectId, request.body);
      return reply.code(201).send(post);
    },
  );

  app.get(
    '/projects/:projectId/posts/:postId',
    {
      schema: {
        tags: ['blog'],
        operationId: 'getPost',
        summary: 'One post, with its text',
        params: postParamsSchema,
        response: { 200: postSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, postId } = request.params;
      return getPost(db, user.id, projectId, postId);
    },
  );

  app.put(
    '/projects/:projectId/posts/:postId',
    {
      schema: {
        tags: ['blog'],
        operationId: 'savePost',
        summary: 'Save a post',
        description:
          'Saving with an old `baseVersion` is refused (409 `version_conflict`). A published ' +
          'post stays published; its new text goes online with the next publish of the site.',
        params: postParamsSchema,
        body: postUpdateSchema,
        response: {
          200: postSchema,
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
      const { projectId, postId } = request.params;
      const { baseVersion, ...fields } = request.body;
      return savePost(db, user.id, projectId, postId, fields, baseVersion);
    },
  );

  app.delete(
    '/projects/:projectId/posts/:postId',
    {
      schema: {
        tags: ['blog'],
        operationId: 'deletePost',
        summary: 'Delete a post',
        params: postParamsSchema,
        response: {
          204: z.null().describe('Deleted.'),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId, postId } = request.params;
      await deletePost(db, user.id, projectId, postId);
      await refresh(projectId, request.log);
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/projects/:projectId/posts/:postId/publish',
    {
      schema: {
        tags: ['blog'],
        operationId: 'publishPost',
        summary: 'Publish a post now, or schedule it',
        description:
          'Without `at`, or with a time that has passed, the post is published now and the ' +
          'site that is online shows it at once; with a later `at` it is scheduled and goes ' +
          'online then by itself.',
        params: postParamsSchema,
        body: publishPostRequestSchema,
        response: {
          200: postSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, postId } = request.params;
      const post = await publishPost(db, user.id, projectId, postId, request.body.at);
      await refresh(projectId, request.log);
      return post;
    },
  );

  app.post(
    '/projects/:projectId/posts/:postId/unpublish',
    {
      schema: {
        tags: ['blog'],
        operationId: 'unpublishPost',
        summary: 'Take a post back to a draft (also a scheduled one)',
        params: postParamsSchema,
        response: {
          200: postSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, postId } = request.params;
      const post = await unpublishPost(db, user.id, projectId, postId);
      await refresh(projectId, request.log);
      return post;
    },
  );
};
