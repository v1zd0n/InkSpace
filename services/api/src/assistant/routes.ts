import { Readable } from 'node:stream';

import {
  type AssistantBackend,
  AssistantUnavailableError,
  canvasOf,
  chatRequestSchema,
  type DrawEvent,
  drawingResponse,
  drawingTexts,
  turnsFromMessages,
} from '@ssb/agent';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../errors.js';
import { getPage } from '../pages/pages.js';
import { getProject } from '../projects/projects.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';

export interface AssistantOptions {
  db: Database;
  /** The assistant with its model; null without a key, and the endpoint answers 503. */
  assistant: AssistantBackend | null;
  /** How many requests a person may send a minute (the model is paid per use). */
  perMinute?: number;
}

/** The request as the contract has it: the open page is always named. */
const requestSchema = chatRequestSchema.extend({ pageId: z.string().min(1) });

const unavailable = () =>
  new HttpError(503, 'assistant_unavailable', 'The assistant is not available right now');

const tooMany = () =>
  new HttpError(429, 'rate_limited', 'Too many requests to the assistant; wait a minute');

/** The first event of a turn first, so a model that cannot answer is a 503, not a broken stream. */
async function started(events: AsyncIterable<DrawEvent>): Promise<AsyncIterable<DrawEvent>> {
  const iterator = events[Symbol.asyncIterator]();
  let first: IteratorResult<DrawEvent>;
  try {
    first = await iterator.next();
  } catch (error) {
    if (error instanceof AssistantUnavailableError) throw unavailable();
    throw error;
  }
  return {
    async *[Symbol.asyncIterator]() {
      if (first.done) return;
      yield first.value;
      for (;;) {
        const next = await iterator.next();
        if (next.done) return;
        yield next.value;
      }
    },
  };
}

export const assistantRoutes: FastifyPluginAsyncZod<AssistantOptions> = async (
  app,
  { db, assistant, perMinute = 20 },
) => {
  // Requests of each person in the last minute.
  const recent = new Map<string, number[]>();
  const allow = (userId: string) => {
    const now = Date.now();
    const times = (recent.get(userId) ?? []).filter((time) => now - time < 60_000);
    if (times.length >= perMinute) return false;
    recent.set(userId, [...times, now]);
    return true;
  };

  app.post(
    '/projects/:projectId/assistant/chat',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'assistantChat',
        summary: 'Ask the assistant to draw on the page or change it; the answer streams',
        description:
          'The AI SDK UI message stream (`x-vercel-ai-ui-message-stream: v1`): text parts, ' +
          '`data-drawing-start`, `data-stroke` (transient), `data-drawing`, ' +
          '`data-drawing-change` (transient) and at most one `data-proposal`.',
        params: projectParamsSchema,
        body: requestSchema,
        response: {
          400: errors.validationFailed,
          401: errors.unauthorized,
          404: errors.notFound,
          429: errorSchema.describe('Too many requests in a minute (`rate_limited`).'),
          503: errorSchema.describe('The assistant is not available (`assistant_unavailable`).'),
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      await getProject(db, user.id, projectId);
      const body = request.body;
      const page = await getPage(db, user.id, { projectId, pageId: body.pageId });
      if (!assistant) throw unavailable();
      if (!allow(user.id)) throw tooMany();

      const abort = new AbortController();
      reply.raw.on('close', () => abort.abort());
      const turns = turnsFromMessages(body.messages);
      const events = await started(
        assistant.drawTurn({
          turns,
          canvas: canvasOf(body),
          language: body.language,
          signal: abort.signal,
        }),
      );
      const answer = drawingResponse({
        events,
        onPageRequest: (pageRequest) =>
          assistant.pageAnswer({
            page: page.page,
            version: page.version,
            request: pageRequest,
            turns,
          }),
        failedText: drawingTexts[body.language].failed,
        noPageText: drawingTexts[body.language].noPage,
      });
      // The stream is written as it comes, past Fastify's serializer.
      reply.hijack();
      reply.raw.writeHead(answer.status, Object.fromEntries(answer.headers.entries()));
      if (answer.body) Readable.fromWeb(answer.body as never).pipe(reply.raw);
      else reply.raw.end();
    },
  );
};
