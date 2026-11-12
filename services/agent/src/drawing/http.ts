import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { clearInterval, setInterval } from 'node:timers';

import { converse } from '../conversation.js';

import { drawingRequestSchema } from './protocol.js';
import { hordeSettings, type HordeSettings } from './horde.js';
import { generateCheckedIllustration } from './illustration.js';
import {
  DrawingProviderError,
  generateDrawing,
  providerSettings,
  providerStatus,
  type ProviderSettings,
} from './provider.js';

export interface DrawingServerOptions {
  env?: NodeJS.ProcessEnv;
  settings?: ProviderSettings;
  imageSettings?: HordeSettings;
  origins?: string[];
  send?: typeof fetch;
  /** Empty when mounted at a prefix by the Studio dev server. */
  prefix?: string;
  /** Accept the hosting Studio's own origin, including its automatically chosen port. */
  sameOrigin?: boolean;
  heartbeatMs?: number;
}

/** The same bounded handler for standalone use and Studio's server-side middleware. */
export function createDrawingHandler({
  env = process.env,
  settings = providerSettings(env),
  imageSettings = hordeSettings(env),
  origins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5174'],
  send = fetch,
  prefix = '/assistant',
  sameOrigin = false,
  heartbeatMs = 10_000,
}: DrawingServerOptions = {}) {
  let active = false;
  let lastFailure: string | null = null;
  let lastDiagnostic: {
    code: string;
    phase: string | null;
    elapsedMs: number;
    errorName: string;
  } | null = null;
  return (req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res);
  };

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    const origin = req.headers.origin;
    let hostOrigin = false;
    if (origin && sameOrigin) {
      try {
        const url = new URL(origin);
        hostOrigin = ['http:', 'https:'].includes(url.protocol) && url.host === req.headers.host;
      } catch {
        /* Invalid origins are refused below. */
      }
    }
    if (origin && !origins.includes(origin) && !hostOrigin)
      return json(403, { code: 'origin_not_allowed' });
    if (origin) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
    res.setHeader('cache-control', 'no-store');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const path = req.url?.split('?')[0];
    if (req.method === 'GET' && path === `${prefix}/status`) {
      const status = await providerStatus(settings, send);
      return json(200, {
        ...status,
        ...(lastFailure === 'drawing_free_unavailable' ? { state: 'free-unavailable' } : {}),
        image: imageSettings.apiKey ? 'configured' : 'key-missing',
        ...(lastDiagnostic ? { lastFailure: lastDiagnostic } : {}),
      });
    }
    if (req.method !== 'POST' || path !== `${prefix}/chat`) return json(404, { code: 'not_found' });
    if (active) return json(429, { code: 'assistant_busy' });
    if (!req.headers['content-type']?.startsWith('application/json'))
      return json(415, { code: 'json_required' });
    active = true;
    const started = Date.now();
    let phase: string | null = null;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const controller = new AbortController();
    const write = (part: unknown) => res.write(`data: ${JSON.stringify(part)}\n\n`);
    const begin = () => {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
        'x-accel-buffering': 'no',
      });
      res.flushHeaders();
      write({ type: 'start', messageId: crypto.randomUUID() });
      heartbeat = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(': keep-alive\n\n');
      }, heartbeatMs);
      heartbeat.unref();
    };
    res.on('close', () => {
      clearInterval(heartbeat);
      controller.abort();
    });
    try {
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += Buffer.byteLength(chunk as Buffer);
        if (bytes > 8_000_000) {
          json(413, { code: 'request_too_large' });
          return;
        }
        chunks.push(chunk as Buffer);
      }
      const parsed = drawingRequestSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString()));
      if (!parsed.success) {
        json(400, { code: 'invalid_drawing_request' });
        return;
      }
      if (parsed.data.page) begin();
      const conversation = await converse(parsed.data, settings, controller.signal, send);
      const painted =
        parsed.data.rendering === 'image' && (!conversation || conversation.task === 'drawing');
      if (painted && !imageSettings.apiKey)
        throw new DrawingProviderError('drawing_image_key_missing', 503);
      if (painted && !res.headersSent) begin();
      const result =
        conversation && conversation.task !== 'drawing'
          ? { text: conversation.text, changes: [], drawing: undefined }
          : painted
            ? await generateCheckedIllustration(
                parsed.data,
                settings,
                imageSettings,
                controller.signal,
                (progress) => {
                  phase = progress.phase;
                  write({ type: 'data-generation-progress', data: progress, transient: true });
                },
                send,
              )
            : await generateDrawing(parsed.data, settings, controller.signal, send);
      lastFailure = null;
      lastDiagnostic = null;
      if (controller.signal.aborted) return;
      // The AI SDK UI message protocol. Send only a fully checked turn, so a failed generation
      // cannot overwrite a drawing. The studio animates the strokes at a drawing hand's speed.
      if (!res.headersSent) begin();
      write({ type: 'text-start', id: 'answer' });
      write({ type: 'text-delta', id: 'answer', delta: result.text });
      write({ type: 'text-end', id: 'answer' });
      if (conversation?.proposal) {
        const id = crypto.randomUUID();
        write({
          type: 'data-proposal',
          id,
          data: {
            ...conversation.proposal,
            id,
            baseVersion: parsed.data.pageVersion ?? 0,
          },
        });
      }
      for (const change of result.changes)
        write({ type: 'data-drawing-change', data: change, transient: true });
      if (result.drawing) {
        if (result.drawing.review?.needsApproval) {
          write({ type: 'data-drawing-candidate', id: result.drawing.id, data: result.drawing });
        } else {
          const { strokes, ...start } = result.drawing;
          delete start.image;
          write({ type: 'data-drawing-start', data: start, transient: true });
          strokes.forEach((stroke, index) =>
            write({
              type: 'data-stroke',
              data: { drawingId: start.id, index, stroke },
              transient: true,
            }),
          );
          write({ type: 'data-drawing', id: start.id, data: result.drawing });
        }
      }
      write({ type: 'finish', finishReason: 'stop' });
      res.end('data: [DONE]\n\n');
    } catch (error) {
      if (controller.signal.aborted) return;
      lastFailure =
        error instanceof DrawingProviderError
          ? error.code
          : error instanceof SyntaxError || (error instanceof Error && error.name === 'ZodError')
            ? 'drawing_invalid_art'
            : error instanceof TypeError ||
                (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))
              ? 'drawing_network_error'
              : 'drawing_unavailable';
      lastDiagnostic = {
        code: lastFailure,
        phase,
        elapsedMs: Date.now() - started,
        errorName: error instanceof Error ? error.name : 'Error',
      };
      if (res.headersSent) {
        write({ type: 'error', errorText: lastFailure ?? 'drawing_unavailable' });
        res.end('data: [DONE]\n\n');
        return;
      }
      json(
        error instanceof SyntaxError
          ? 400
          : error instanceof DrawingProviderError
            ? error.status
            : 503,
        { code: lastFailure },
      );
    } finally {
      clearInterval(heartbeat);
      active = false;
    }
  }
}

/** Optional standalone process. Studio mounts the handler itself and needs no extra port. */
export function createDrawingServer(options: DrawingServerOptions = {}) {
  return createServer(createDrawingHandler(options));
}
