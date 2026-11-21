import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

import type { RateLimiter } from '@ssb/runtime';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../errors.js';
import { getPage } from '../pages/pages.js';
import { requireRole } from '../projects/members.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';
import { type AgentClient, AgentUnavailable } from './agent.js';

/** A chat request may carry the drawings of the open painting; the agent takes up to 8 MB too. */
export const chatBodyLimit = 8 * 1024 * 1024;

/** How long the API remembers whose a picture's job is (a picture waits up to about an hour). */
const jobMemoryMs = 3 * 60 * 60 * 1000;

const chatRequestSchema = z
  .object({
    messages: z.array(z.object({ role: z.string(), parts: z.array(z.unknown()) }).loose()).min(1),
    pageId: z.string().min(1),
    language: z.enum(['bg', 'en']).catch('bg'),
    selectedBlockId: z.string().max(100).nullable().optional(),
    editRegion: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
    rendering: z.enum(['image', 'vector']).optional(),
    canvas: z.looseObject({ drawings: z.array(z.looseObject({})) }).optional(),
    site: z.boolean().optional(),
  })
  .loose()
  .meta({ id: 'AssistantChatRequest' });

const artRequestSchema = z
  .looseObject({
    slot: z.string().min(1).max(40),
    kind: z.string().min(1).max(40),
    subject: z.string().max(2000),
  })
  .meta({ id: 'SiteArtRequest' });
const artJobSchema = z.object({ id: z.string() }).meta({ id: 'SiteArtJob' });
const artStateSchema = z
  .looseObject({ state: z.enum(['waiting', 'done', 'failed']) })
  .meta({ id: 'SiteArtState' });
const jobParamsSchema = projectParamsSchema.extend({ jobId: z.string().min(1).max(100) });

const offline = errorSchema.describe(
  "The snail's server is not running or cannot be reached (`drawing_service_offline`).",
);
const busy = errorSchema.describe(
  'Too many requests to the snail, or a picture is already being painted (`assistant_busy`).',
);

const serviceOffline = () =>
  new HttpError(503, 'drawing_service_offline', "The snail's server is not available");

interface AssistantOptions {
  db: Database;
  /** The snail's server; without it every request answers 503. */
  agent: AgentClient | null;
  /** Requests a person may send to the snail (by account); none: no limit. */
  limit?: RateLimiter | null;
  now?: () => number;
}

/**
 * The snail in production (B14): the studio's requests go through the API, which checks the
 * session and the role, adds the open page from the database, and passes them on to the agent.
 * The agent itself is never reachable from outside, so its keys cannot be used by strangers.
 */
export const assistantRoutes: FastifyPluginAsyncZod<AssistantOptions> = async (
  app,
  { db, agent, limit = null, now = () => Date.now() },
) => {
  /** Whose each picture's job is, so nobody else can ask about it or stop it. */
  const jobs = new Map<string, { userId: string; projectId: string; at: number }>();

  /** The person may edit the project, has the agent, and has not used up their requests. */
  async function allowed(request: FastifyRequest<{ Params: { projectId: string } }>) {
    const user = await requireUser(db, request);
    await requireRole(db, user.id, request.params.projectId, 'editor');
    if (!agent) throw serviceOffline();
    const hit = limit?.hit(user.id);
    if (hit && !hit.allowed)
      throw new HttpError(429, 'assistant_busy', 'Too many requests to the snail', {
        retryAfterSeconds: hit.retryAfterSeconds,
      });
    return { user, agent };
  }

  /** Sends to the agent; one that cannot be reached is the same as none. */
  async function ask(
    client: AgentClient,
    ...[path, init]: Parameters<AgentClient['send']>
  ): Promise<Response> {
    try {
      return await client.send(path, init);
    } catch (error) {
      if (error instanceof AgentUnavailable) throw serviceOffline();
      throw error;
    }
  }

  /** The agent's refusal as it is when it says why; else the snail is down. */
  async function refusal(answer: Response): Promise<never> {
    const body = (await answer.json().catch(() => null)) as { code?: unknown } | null;
    if (typeof body?.code === 'string' && answer.status < 500 && answer.status !== 404)
      throw new HttpError(answer.status, body.code, 'The snail refused the request');
    if (typeof body?.code === 'string' && answer.status === 503)
      throw new HttpError(503, body.code, 'The snail cannot do this right now');
    if (typeof body?.code === 'string' && answer.status === 502)
      throw new HttpError(502, body.code, 'The snail could not do this');
    throw serviceOffline();
  }

  /** A JSON answer of the agent, passed on. */
  async function passOn(answer: Response, reply: FastifyReply) {
    if (!answer.ok) return refusal(answer);
    return reply.code(answer.status).send(await answer.json());
  }

  /** The job of `jobId` when it is this person's, in this project. */
  function ownJob(userId: string, projectId: string, jobId: string) {
    const job = jobs.get(jobId);
    if (!job || job.userId !== userId || job.projectId !== projectId)
      throw new HttpError(404, 'not_found', 'There is no such picture');
    return job;
  }

  function forgetOldJobs() {
    for (const [id, job] of jobs) if (now() - job.at > jobMemoryMs) jobs.delete(id);
  }

  app.post(
    '/projects/:projectId/assistant/chat',
    {
      bodyLimit: chatBodyLimit,
      schema: {
        tags: ['assistant'],
        operationId: 'assistantChat',
        summary: 'Ask the assistant for a change of the open page; the answer streams',
        description:
          'Editors and the owner. The API adds the open page from the database and passes the ' +
          "request on to the snail's server. The answer is the AI SDK UI message stream " +
          '(server-sent events): text, at most one `data-proposal`, the questions and the ' +
          'proposal of a whole site, and the strokes of a drawing. Nothing is saved.',
        params: projectParamsSchema,
        body: chatRequestSchema,
        response: {
          200: z.string().describe('The answer, streamed (`text/event-stream`).'),
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          429: busy,
          503: offline,
        },
      },
    },
    async (request, reply) => {
      const { user, agent: client } = await allowed(request);
      const { projectId } = request.params;
      const { pageId, ...said } = request.body;
      const { page, version } = await getPage(db, user.id, { projectId, pageId });
      const controller = new AbortController();
      // People closed the chat or the page: the agent stops too.
      request.raw.on('close', () => controller.abort());
      reply.raw.on('close', () => controller.abort());
      const answer = await ask(client, '/chat', {
        method: 'POST',
        body: { ...said, page, pageVersion: version },
        signal: controller.signal,
      });
      if (!answer.ok) return refusal(answer);
      if (!answer.body) throw serviceOffline();
      for (const header of ['content-type', 'x-vercel-ai-ui-message-stream']) {
        const value = answer.headers.get(header);
        if (value) reply.header(header, value);
      }
      // No proxy in between may hold the stream back.
      reply.header('cache-control', 'no-cache').header('x-accel-buffering', 'no');
      // A stream goes out as it comes; Fastify never serializes it.
      const streamed = Readable.fromWeb(answer.body as WebReadableStream<Uint8Array>);
      return reply.send(streamed as unknown as string);
    },
  );

  app.post(
    '/projects/:projectId/assistant/art',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'startSiteArt',
        summary: 'Start painting one picture of a site',
        description:
          'Editors and the owner. A picture waits minutes in the free queue, so this only ' +
          'starts a job; the studio asks about it every few seconds. One picture at a time.',
        params: projectParamsSchema,
        body: artRequestSchema,
        response: {
          202: artJobSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          429: busy,
          503: offline,
        },
      },
    },
    async (request, reply) => {
      const { user, agent: client } = await allowed(request);
      forgetOldJobs();
      const answer = await ask(client, '/art', { method: 'POST', body: request.body });
      if (!answer.ok) return refusal(answer);
      const { id } = artJobSchema.parse(await answer.json());
      jobs.set(id, { userId: user.id, projectId: request.params.projectId, at: now() });
      return reply.code(202).send({ id });
    },
  );

  app.get(
    '/projects/:projectId/assistant/art/:jobId',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'siteArtState',
        summary:
          'Where a picture of a site is: waiting (with its place in the queue), done or failed',
        params: jobParamsSchema,
        response: {
          200: artStateSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          503: offline,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId, jobId } = request.params;
      await requireRole(db, user.id, projectId, 'editor');
      ownJob(user.id, projectId, jobId);
      if (!agent) throw serviceOffline();
      const answer = await ask(agent, `/art/${encodeURIComponent(jobId)}`, { method: 'GET' });
      if (answer.status === 404) throw new HttpError(404, 'not_found', 'There is no such picture');
      return passOn(answer, reply);
    },
  );

  app.delete(
    '/projects/:projectId/assistant/art/:jobId',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'stopSiteArt',
        summary: 'Stop painting a picture of a site',
        params: jobParamsSchema,
        response: {
          204: z.null().describe('Stopped.'),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId, jobId } = request.params;
      await requireRole(db, user.id, projectId, 'editor');
      ownJob(user.id, projectId, jobId);
      jobs.delete(jobId);
      if (agent)
        await agent
          .send(`/art/${encodeURIComponent(jobId)}`, { method: 'DELETE' })
          .catch(() => undefined);
      return reply.code(204).send(null);
    },
  );
};
