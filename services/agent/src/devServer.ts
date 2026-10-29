import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import Anthropic from '@anthropic-ai/sdk';

import { drawingResponse } from './drawing/uiStream.js';
import { streamDrawingTurn } from './drawing/streamDrawing.js';
import { canvasOf, chatRequestSchema, drawingTexts, turnsFromMessages } from './drawing/turns.js';

/**
 * The drawing assistant on its own, for development (`pnpm --filter @ssb/agent dev`): the
 * studio's mock API forwards drawing requests here when `VITE_AGENT_URL` is set, so drawing with
 * Claude works without the database. It needs `ANTHROPIC_API_KEY` in the repository's `.env`.
 */
const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const port = Number(process.env.AGENT_PORT ?? 8100);
const origin = process.env.STUDIO_ORIGIN ?? 'http://localhost:5173';
const model = process.env.ASSISTANT_MODEL ?? 'claude-opus-5-5';
const client = new Anthropic();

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
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ code: 'validation_failed', message: 'Bad request' }));
        return;
      }
      const { language } = parsed.data;
      const abort = new AbortController();
      response.on('close', () => abort.abort());
      const answer = drawingResponse({
        events: streamDrawingTurn({
          client,
          model,
          turns: turnsFromMessages(parsed.data.messages),
          canvas: canvasOf(parsed.data),
          language,
          signal: abort.signal,
        }),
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
  console.log(`The drawing assistant listens on http://127.0.0.1:${port} (model ${model}).`);
});
