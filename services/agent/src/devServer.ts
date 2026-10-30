import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { drawingProvider } from './backend.js';
import { canvasOf, chatRequestSchema, drawingTexts, turnsFromMessages } from './drawing/turns.js';
import { afterFirstEvent, drawingResponse } from './drawing/uiStream.js';

/**
 * The drawing assistant on its own, for development (`pnpm dev` starts it): the studio's mock
 * API forwards drawing requests here, so drawing with a real model works without the database.
 * It needs `GEMINI_API_KEY` (with `ASSISTANT_PROVIDER=gemini`) or `ANTHROPIC_API_KEY` in the
 * repository's `.env`; without a key it answers 503 and the studio draws from its library.
 */
const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const port = Number(process.env.AGENT_PORT ?? 8100);
const origin = process.env.STUDIO_ORIGIN ?? 'http://localhost:5173';
const provider = drawingProvider(process.env);

function sendJson(response: import('node:http').ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

const server = createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Allow-Headers', 'content-type');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  if (request.method !== 'POST' || request.url !== '/assistant/chat') {
    response.writeHead(404).end();
    return;
  }
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    void (async () => {
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        body = null;
      }
      const parsed = chatRequestSchema.safeParse(body);
      if (!parsed.success) {
        sendJson(response, 400, { code: 'validation_failed', message: 'Bad request' });
        return;
      }
      if (!provider) {
        sendJson(response, 503, { code: 'assistant_unavailable', message: 'No API key' });
        return;
      }
      const { language } = parsed.data;
      const abort = new AbortController();
      response.on('close', () => abort.abort());
      let events;
      try {
        events = await afterFirstEvent(
          provider.drawTurn({
            turns: turnsFromMessages(parsed.data.messages),
            canvas: canvasOf(parsed.data),
            language,
            signal: abort.signal,
          }),
        );
      } catch (error) {
        // The model failed at once (a wrong key, no billing): the studio draws from its library.
        const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
        console.error('The model did not answer:', cause instanceof Error ? cause.message : cause);
        sendJson(response, 503, { code: 'assistant_unavailable', message: 'The model failed' });
        return;
      }
      const answer = drawingResponse({
        events,
        failedText: drawingTexts[language].failed,
        noPageText: drawingTexts[language].noPage,
      });
      response.writeHead(answer.status, Object.fromEntries(answer.headers.entries()));
      if (answer.body) Readable.fromWeb(answer.body as never).pipe(response);
      else response.end();
    })();
  });
});

server.listen(port, '127.0.0.1', () => {
  const which = provider ? `${provider.name}, model ${provider.model}` : 'no API key: answers 503';
  console.log(`The drawing assistant listens on http://127.0.0.1:${port} (${which}).`);
});
