import { Readable } from 'node:stream';
import { createRateLimiter } from '@ssb/runtime';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError, notFound } from '../errors.js';
import { getPage } from '../pages/pages.js';
import { requireRole } from '../projects/members.js';

interface Options {
  db: Database;
  /** Private URL of the agent service, supplied by the deployment. */
  upstream: string;
}

export const assistantProxy: FastifyPluginAsync<Options> = async (app, { db, upstream }) => {
  const base = new URL(upstream);
  if (!['http:', 'https:'].includes(base.protocol)) throw new Error('Invalid assistant URL');
  const configured = base.href.replace(/\/+$/, '');
  const limit = createRateLimiter({ limit: 20, windowMs: 60_000 });
  const jobs = new Map<string, { projectId: string; expiresAt: number }>();
  app.route<{ Params: { projectId: string; '*': string } }>({
    url: '/projects/:projectId/assistant/*',
    method: ['GET', 'POST', 'DELETE'],
    bodyLimit: 8 * 1024 * 1024,
    async handler(request, reply) {
      const { projectId } = request.params;
      const user = await requireUser(db, request);
      await requireRole(db, user.id, projectId, 'editor');
      const path = request.params['*'];
      const start = request.method === 'POST' && path === 'art';
      const chat = request.method === 'POST' && path === 'chat';
      const speech = request.method === 'POST' && path === 'speech';
      const check = /^(art)\/([a-f0-9-]+)$/i.exec(path);
      if (!start && !chat && !speech && !(check && request.method !== 'POST'))
        throw notFound('Assistant action');
      if ((start || chat || speech) && !limit.hit(user.id).allowed) {
        throw new HttpError(429, 'rate_limited', 'Try again shortly');
      }
      for (const [id, expiry] of jobs) {
        if (expiry.expiresAt < Date.now()) jobs.delete(id);
      }
      if (check && jobs.get(check[2]!)?.projectId !== projectId) throw notFound('Art job');
      let body = request.body;
      if (chat) {
        const parsed = z
          .object({ pageId: z.string().min(1).max(100) })
          .passthrough()
          .safeParse(body);
        if (!parsed.success) throw new HttpError(400, 'validation_failed', 'Choose a page to edit');
        const { page, version } = await getPage(db, user.id, {
          projectId,
          pageId: parsed.data.pageId,
        });
        body = { ...parsed.data, page, pageVersion: version };
      }
      const controller = new AbortController();
      reply.raw.once('close', () => controller.abort());
      let response;
      try {
        response = await fetch(`${configured}/assistant/${path}`, {
          method: request.method,
          redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20 * 60_000)]),
          ...(request.method !== 'POST'
            ? {}
            : {
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
              }),
        });
      } catch {
        throw new HttpError(503, 'assistant_unavailable', 'The assistant is unavailable');
      }
      if (chat || speech) {
        reply.header('cache-control', 'no-store');
        const protocol = response.headers.get('x-vercel-ai-ui-message-stream');
        if (protocol) reply.header('x-vercel-ai-ui-message-stream', protocol);
        return reply
          .code(response.status)
          .type(response.headers.get('content-type') ?? 'application/json')
          .send(response.body ? Readable.fromWeb(response.body) : '');
      }
      const json: unknown = await response.json();
      if (start && response.status === 202) {
        const { id } = z.object({ id: z.uuid() }).parse(json);
        jobs.set(id, { projectId, expiresAt: Date.now() + 60 * 60_000 });
      } else if (
        check &&
        (request.method === 'DELETE' ||
          response.status === 404 ||
          (json && typeof json === 'object' && 'state' in json && json.state !== 'waiting'))
      ) {
        jobs.delete(check[2]!);
      }
      return reply.code(response.status).send(json);
    },
  });
};
