import { createRateLimiter } from '@ssb/runtime';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, type TestUser, useTestApp } from '../test/helpers.js';
import { type AgentClient, AgentUnavailable, httpAgent } from './agent.js';

interface Sent {
  path: string;
  method: string;
  body?: unknown;
}

const stream = [
  'data: {"type":"start"}\n\n',
  'data: {"type":"text-delta","id":"answer","delta":"Готово."}\n\n',
  'data: [DONE]\n\n',
].join('');

/** A stand-in for the snail's server that answers by path and keeps what it got. */
function fakeAgent(answer: (sent: Sent) => Response | never) {
  const sent: Sent[] = [];
  const client: AgentClient = {
    async send(path, { method, body }) {
      const request = { path, method, ...(body === undefined ? {} : { body }) };
      sent.push(request);
      return answer(request);
    },
  };
  return { client, sent };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The snail that answers a chat with a short stream and paints at once. */
const working = () =>
  fakeAgent(({ path, method }) => {
    if (path === '/chat')
      return new Response(stream, {
        headers: {
          'content-type': 'text/event-stream',
          'x-vercel-ai-ui-message-stream': 'v1',
        },
      });
    if (path === '/art' && method === 'POST') return json(202, { id: 'job-1' });
    if (path === '/art/job-1' && method === 'GET')
      return json(200, { state: 'waiting', progress: { phase: 'queued', position: 4 } });
    if (path === '/art/job-1' && method === 'DELETE') return json(200, {});
    return json(404, { code: 'not_found' });
  });

const chat = (pageId: string) => ({
  pageId,
  language: 'bg',
  messages: [{ id: 'm1', role: 'user', parts: [{ type: 'text', text: 'По-голямо заглавие' }] }],
});

const art = { slot: 'scene', kind: 'scene', kit: 'gouache', subject: 'A street', palette: '' };

describe("the snail's chat and pictures through the API", () => {
  const context = useTestApp();
  const apps: FastifyInstance[] = [];
  afterAll(() => Promise.all(apps.map((app) => app.close())));

  async function appWith(agent: AgentClient | null, limit = 0) {
    const app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      agent,
      assistantLimit: limit ? createRateLimiter({ limit, windowMs: 60_000 }) : null,
      logger: false,
    });
    apps.push(app);
    return app;
  }

  async function owner(app: FastifyInstance) {
    const user = await registerUser(app);
    return { user, project: await createProject(app, user) };
  }

  const post = (
    app: FastifyInstance,
    user: TestUser,
    url: string,
    payload: Record<string, unknown>,
  ) => app.inject({ method: 'POST', url: `/api${url}`, cookies: user.cookies, payload });

  it('adds the open page from the database and passes the streamed answer on', async () => {
    const agent = working();
    const app = await appWith(agent.client);
    const { user, project } = await owner(app);

    const response = await post(
      app,
      user,
      `/projects/${project.id}/assistant/chat`,
      chat(project.homePageId),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/event-stream/);
    expect(response.headers['x-vercel-ai-ui-message-stream']).toBe('v1');
    expect(response.body).toBe(stream);
    const [sent] = agent.sent;
    expect(sent).toMatchObject({ path: '/chat', method: 'POST' });
    const body = sent!.body as Record<string, unknown>;
    expect(body).toMatchObject({ language: 'bg', pageVersion: 0, messages: chat('').messages });
    expect(body.page).toMatchObject({ id: project.homePageId });
    expect(body).not.toHaveProperty('pageId');
  });

  it('starts a picture, says where it is and stops it, only for the one who started it', async () => {
    const agent = working();
    const app = await appWith(agent.client);
    const { user, project } = await owner(app);
    const editor = await registerUser(app);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    const job = `/api/projects/${project.id}/assistant/art/job-1`;

    const started = await post(app, user, `/projects/${project.id}/assistant/art`, art);
    expect(started.statusCode).toBe(202);
    expect(started.json()).toEqual({ id: 'job-1' });
    expect(agent.sent[0]).toEqual({ path: '/art', method: 'POST', body: art });

    const waiting = await app.inject({ method: 'GET', url: job, cookies: user.cookies });
    expect(waiting.statusCode).toBe(200);
    expect(waiting.json()).toEqual({
      state: 'waiting',
      progress: { phase: 'queued', position: 4 },
    });

    // Someone else on the team, or a job that was never started, is not there.
    expect(
      (await app.inject({ method: 'GET', url: job, cookies: editor.cookies })).statusCode,
    ).toBe(404);
    const unknown = `/api/projects/${project.id}/assistant/art/job-2`;
    expect(
      (await app.inject({ method: 'GET', url: unknown, cookies: user.cookies })).statusCode,
    ).toBe(404);

    const stopped = await app.inject({ method: 'DELETE', url: job, cookies: user.cookies });
    expect(stopped.statusCode).toBe(204);
    expect(agent.sent.at(-1)).toEqual({ path: '/art/job-1', method: 'DELETE' });
    expect((await app.inject({ method: 'GET', url: job, cookies: user.cookies })).statusCode).toBe(
      404,
    );
  });

  it('passes on why the snail refused, and is offline without it or when it is down', async () => {
    const refusing = fakeAgent(() => json(429, { code: 'assistant_busy' }));
    const app = await appWith(refusing.client);
    const { user, project } = await owner(app);
    const busy = await post(app, user, `/projects/${project.id}/assistant/art`, art);
    expect(busy.statusCode).toBe(429);
    expect(busy.json().code).toBe('assistant_busy');

    const down = fakeAgent(() => {
      throw new AgentUnavailable('connect ECONNREFUSED');
    });
    const failing = fakeAgent(() => new Response('Bad Gateway', { status: 502 }));
    for (const agent of [null, down.client, failing.client]) {
      const offline = await appWith(agent);
      const { user: someone, project: theirs } = await owner(offline);
      for (const [url, payload] of [
        [`/projects/${theirs.id}/assistant/chat`, chat(theirs.homePageId)],
        [`/projects/${theirs.id}/assistant/art`, art],
      ] as const) {
        const response = await post(offline, someone, url, payload);
        expect(response.statusCode).toBe(503);
        expect(response.json().code).toBe('drawing_service_offline');
      }
    }
  });

  it('is only for people who may edit the project, on its own pages', async () => {
    const agent = working();
    const app = await appWith(agent.client);
    const { user, project } = await owner(app);
    const viewer = await registerUser(app);
    const stranger = await registerUser(app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const url = `/projects/${project.id}/assistant/chat`;

    expect((await post(app, viewer, url, chat(project.homePageId))).statusCode).toBe(403);
    expect((await post(app, stranger, url, chat(project.homePageId))).statusCode).toBe(404);
    expect(
      (await post(app, { ...user, cookies: {} }, url, chat(project.homePageId))).statusCode,
    ).toBe(401);
    const other = await createProject(app, stranger);
    expect((await post(app, user, url, chat(other.homePageId))).statusCode).toBe(404);
    expect((await post(app, user, url, { pageId: project.homePageId })).statusCode).toBe(400);
    expect(agent.sent).toEqual([]);
  });

  it('stops a person who sends too many requests', async () => {
    const agent = working();
    const app = await appWith(agent.client, 2);
    const { user, project } = await owner(app);
    const url = `/projects/${project.id}/assistant/chat`;
    expect((await post(app, user, url, chat(project.homePageId))).statusCode).toBe(200);
    expect((await post(app, user, url, chat(project.homePageId))).statusCode).toBe(200);
    const third = await post(app, user, url, chat(project.homePageId));
    expect(third.statusCode).toBe(429);
    expect(third.json().code).toBe('assistant_busy');
    expect(agent.sent).toHaveLength(2);
  });
});

describe('httpAgent', () => {
  let service: FastifyInstance;
  let url: string;

  beforeAll(async () => {
    // A stand-in for services/agent with the same paths.
    service = Fastify();
    service.post('/assistant/art', async (request, reply) =>
      reply.code(202).send({ id: 'job-9', got: request.body }),
    );
    url = await service.listen({ host: '127.0.0.1', port: 0 });
  });
  afterAll(() => service.close());

  it('sends JSON under /assistant and gives the answer as it is', async () => {
    const answer = await httpAgent({ url: `${url}/` }).send('/art', {
      method: 'POST',
      body: { slot: 'scene' },
    });
    expect(answer.status).toBe(202);
    expect(await answer.json()).toEqual({ id: 'job-9', got: { slot: 'scene' } });
  });

  it('says the agent cannot be reached', async () => {
    await expect(
      httpAgent({ url: 'http://127.0.0.1:1' }).send('/status', { method: 'GET' }),
    ).rejects.toBeInstanceOf(AgentUnavailable);
  });
});
