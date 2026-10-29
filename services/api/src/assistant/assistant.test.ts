import { type AssistantBackend, AssistantUnavailableError, type DrawEvent } from '@ssb/agent';
import { describe, expect, it } from 'vitest';

import { createProject, registerUser, useTestApp } from '../test/helpers.js';

const stroke = { points: '10,10 90,90', brush: 'pen' as const, color: '#2a2522', width: 2 };
const head = { name: 'Ракета', style: { kind: 'illustration' as const }, place: 'center' as const };

/** A stand-in for Claude: draws a rocket, or answers about the page, or fails. */
function fakeAssistant(mode: 'draw' | 'page' | 'fail'): AssistantBackend & { asked: unknown[] } {
  const asked: unknown[] = [];
  return {
    asked,
    async *drawTurn(options) {
      asked.push(options);
      if (mode === 'fail') throw new AssistantUnavailableError(new Error('down'));
      yield { type: 'text', text: 'Рисувам ракета.' } satisfies DrawEvent;
      if (mode === 'page') {
        yield { type: 'page-request', request: 'по-голямо заглавие' };
        return;
      }
      yield { type: 'drawing-start', id: 'd1', head };
      yield { type: 'stroke', drawingId: 'd1', index: 0, stroke };
      yield { type: 'drawing', id: 'd1', head, strokes: [stroke] };
    },
    async pageAnswer({ page, version, request }) {
      asked.push({ page: page.id, version, request });
      return { text: 'Предлагам по-голямо заглавие.', proposal: { id: 'p1', operations: [] } };
    },
  };
}

const ask = (text: string, pageId = 'home') => ({
  messages: [{ id: 'm1', role: 'user', parts: [{ type: 'text', text }] }],
  pageId,
  language: 'bg',
  canvas: { width: 1280, height: 900, drawings: [], selected: null },
});

/** The chunks of a UI message stream answer. */
const chunks = (body: string) =>
  body
    .split('\n')
    .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]')
    .map((line) => JSON.parse(line.slice(6)) as { type: string; [key: string]: unknown });

describe('POST /api/projects/:projectId/assistant/chat', () => {
  describe('with a model that draws', () => {
    const assistant = fakeAssistant('draw');
    const context = useTestApp({ assistant });

    it('streams the sentence, the strokes and the whole drawing', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/assistant/chat`,
        cookies: user.cookies,
        payload: ask('нарисувай ракета', project.homePageId),
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers['x-vercel-ai-ui-message-stream']).toBe('v1');
      const types = chunks(response.body).map((chunk) => chunk.type);
      expect(types).toEqual([
        'start',
        'text-start',
        'text-delta',
        'text-end',
        'data-drawing-start',
        'data-stroke',
        'data-drawing',
        'finish',
      ]);
      expect(assistant.asked[0]).toMatchObject({
        turns: [{ role: 'user', text: 'нарисувай ракета' }],
        canvas: { width: 1280 },
        language: 'bg',
      });
    });

    it("needs a session and the person's own project, and a request that fits", async () => {
      const owner = await registerUser(context.app);
      const project = await createProject(context.app, owner);
      const stranger = await registerUser(context.app);
      const url = `/api/projects/${project.id}/assistant/chat`;
      const payload = ask('x', project.homePageId);
      expect((await context.app.inject({ method: 'POST', url, payload })).statusCode).toBe(401);
      expect(
        (
          await context.app.inject({
            method: 'POST',
            url,
            cookies: stranger.cookies,
            payload,
          })
        ).statusCode,
      ).toBe(404);
      const bad = await context.app.inject({
        method: 'POST',
        url,
        cookies: owner.cookies,
        payload: { messages: [] },
      });
      expect(bad.statusCode).toBe(400);
    });
  });

  describe('with a request about the page', () => {
    const assistant = fakeAssistant('page');
    const context = useTestApp({ assistant });

    it('answers with the page assistant and its proposal for the page version it read', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/assistant/chat`,
        cookies: user.cookies,
        payload: ask('направи заглавието по-голямо', project.homePageId),
      });
      const all = chunks(response.body);
      expect(all.find((chunk) => chunk.type === 'data-proposal')).toMatchObject({ id: 'p1' });
      expect(assistant.asked[1]).toEqual({
        page: project.homePageId,
        version: 0,
        request: 'по-голямо заглавие',
      });
    });
  });

  describe('when the model cannot answer', () => {
    const context = useTestApp({ assistant: fakeAssistant('fail') });

    it('answers 503 before anything streams', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/assistant/chat`,
        cookies: user.cookies,
        payload: ask('нарисувай ракета', project.homePageId),
      });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({ code: 'assistant_unavailable' });
    });
  });

  describe('without a model', () => {
    const context = useTestApp();

    it('answers 503', async () => {
      const user = await registerUser(context.app);
      const project = await createProject(context.app, user);
      const response = await context.app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/assistant/chat`,
        cookies: user.cookies,
        payload: ask('нарисувай ракета', project.homePageId),
      });
      expect(response.statusCode).toBe(503);
    });
  });
});
