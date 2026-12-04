import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { clearInterval, setInterval } from 'node:timers';

import { fonts, registry } from '@ssb/blocks';

import { converse } from '../conversation.js';
import { capabilitiesOf } from '../site/build.js';
import { type ConversationLine, makeSite, type SiteModel } from '../site/maker.js';
import { researchTopic } from '../site/research.js';
import {
  adaptSubject,
  paintSlot,
  type SiteArt,
  siteArtRequestSchema,
  visionCheck,
} from '../site/paintSlot.js';
import { groqJson } from './imagePlanner.js';

import { drawingRequestSchema } from './protocol.js';
import { hordeSettings, type HordeSettings } from './horde.js';
import { generateCheckedIllustration } from './illustration.js';
import { speechHandler } from './speech.js';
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
  /** How long a picture is painted without anyone asking about it. */
  artJobPatienceMs?: number;
  /** How many pictures may be painted at once. */
  artJobsMax?: number;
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
  artJobPatienceMs = 2 * 60_000,
  artJobsMax = Number(process.env.ART_JOBS_MAX) || 4,
}: DrawingServerOptions = {}) {
  const speak = speechHandler(env, send);
  let active = false;
  let lastFailure: string | null = null;
  let lastDiagnostic: {
    code: string;
    phase: string | null;
    elapsedMs: number;
    errorName: string;
  } | null = null;
  /**
   * The pictures of a site, as jobs: `POST …/art` starts one (202 with its id), `GET …/art/<id>`
   * tells where it is and gives the picture when it is done, `DELETE …/art/<id>` stops it. A
   * picture waits many minutes in the free queue, longer than a browser keeps one request open
   * (a service worker is stopped after five minutes), so the studio asks every few seconds
   * instead. A job nobody asks about for a while is stopped, and a finished one is kept a while.
   */
  const artJobs = new Map<
    string,
    {
      controller: AbortController;
      asked: number;
      progress: unknown;
      result?: { art: SiteArt } | { code: string };
    }
  >();
  const forgetJobs = () => {
    const now = Date.now();
    for (const [id, job] of artJobs) {
      if (job.result ? now - job.asked > 10 * 60_000 : now - job.asked > artJobPatienceMs) {
        job.controller.abort();
        artJobs.delete(id);
      }
    }
  };

  return (req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res);
  };

  /** The site the conversation asks for, or the snail's questions about it (site/maker.ts). */
  async function siteFromConversation(
    request: ReturnType<typeof drawingRequestSchema.parse>,
    signal: AbortSignal,
    onPhase: Parameters<typeof makeSite>[0]['onPhase'],
    onConcept: Parameters<typeof makeSite>[0]['onConcept'],
  ) {
    if (!('provider' in settings) || settings.provider !== 'groq' || !settings.apiKey)
      throw new DrawingProviderError('assistant_model_unavailable', 503);
    const groq = settings;
    // A whole site is several requests; the free tier may make it wait a minute between them.
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(6 * 60_000)]);
    const model: SiteModel = {
      json: ({ system, user, maxTokens, temperature }) =>
        groqJson(
          groq,
          groq.model,
          [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          deadline,
          send,
          maxTokens,
          temperature,
        ),
    };
    const conversation: ConversationLine[] = request.messages
      .filter((message) => message.role !== 'system')
      .map((message) => ({
        role: message.role as 'user' | 'assistant',
        text: message.parts
          .filter((part) => part.type === 'text')
          .map((part) => part.text ?? '')
          .join('\n'),
      }))
      .filter((line) => line.text.trim());
    try {
      return await makeSite({
        conversation,
        language: request.language,
        research: (topic, language) => researchTopic(topic, language, send),
        model,
        registry,
        capabilities: capabilitiesOf(
          registry,
          fonts.map((font) => font.id),
        ),
        ...(onPhase ? { onPhase } : {}),
        ...(onConcept ? { onConcept } : {}),
      });
    } catch (error) {
      if (error instanceof DrawingProviderError || signal.aborted) throw error;
      // What went wrong stays in the server's log (never the words of the request).
      console.warn('site maker:', error instanceof Error ? error.message.slice(0, 300) : error);
      throw new DrawingProviderError('site_failed', 502);
    }
  }

  async function startArt(req: IncomingMessage, json: (status: number, value: unknown) => void) {
    forgetJobs();
    // The pictures of a site are painted together: each waits in its own place in the queue.
    if ([...artJobs.values()].filter((job) => !job.result).length >= artJobsMax)
      return json(429, { code: 'assistant_busy' });
    if (!req.headers['content-type']?.startsWith('application/json'))
      return json(415, { code: 'json_required' });
    if (!imageSettings.apiKey) return json(503, { code: 'drawing_image_key_missing' });
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    let body: unknown = null;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      /* Refused below. */
    }
    const parsed = siteArtRequestSchema.safeParse(body);
    if (!parsed.success) return json(400, { code: 'invalid_drawing_request' });
    const id = crypto.randomUUID();
    const job: {
      controller: AbortController;
      asked: number;
      progress: unknown;
      result?: { art: SiteArt } | { code: string };
    } = { controller: new AbortController(), asked: Date.now(), progress: { phase: 'queued' } };
    artJobs.set(id, job);
    const { signal } = job.controller;
    void (async () => {
      try {
        // A ready-made site's picture is first written for the site it is painted for.
        const request = await adaptSubject(parsed.data, settings, signal, send);
        const art = await paintSlot(request, imageSettings, {
          signal,
          send,
          check: visionCheck(settings, signal, send),
          onProgress: (progress) => {
            if (progress.phase !== 'done') job.progress = progress;
          },
        });
        job.result = { art };
      } catch (error) {
        job.result = {
          code: error instanceof DrawingProviderError ? error.code : 'drawing_unavailable',
        };
        // Why a picture failed stays in the server's log (never the words of the request).
        if (!signal.aborted)
          console.warn(
            'site art:',
            parsed.data.slot,
            job.result.code,
            error instanceof DrawingProviderError ? '' : String(error).slice(0, 300),
          );
      }
    })();
    return json(202, { id });
  }

  function askArt(id: string, method: string, json: (status: number, value: unknown) => void) {
    forgetJobs();
    const job = artJobs.get(id);
    if (!job) return json(404, { code: 'not_found' });
    job.asked = Date.now();
    if (method === 'DELETE') {
      job.controller.abort();
      artJobs.delete(id);
      return json(200, { state: 'stopped' });
    }
    // A finished picture stays for a while (forgetJobs), so a lost answer does not lose it.
    if (!job.result) return json(200, { state: 'waiting', progress: job.progress });
    return 'art' in job.result
      ? json(200, { state: 'done', art: job.result.art })
      : json(200, { state: 'failed', code: job.result.code });
  }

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
    if (req.method === 'POST' && path === `${prefix}/speech`) {
      // The standalone agent is reached through the authenticated API. The embedded Vite
      // handler accepts speech only from its own loopback page.
      if (
        sameOrigin
          ? !hostOrigin ||
            !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host ?? '')
          : Boolean(origin)
      )
        return json(403, { code: 'origin_not_allowed' });
      return speak(req, res);
    }
    if (req.method === 'GET' && path === `${prefix}/status`) {
      const status = await providerStatus(settings, send);
      return json(200, {
        ...status,
        ...(lastFailure === 'drawing_free_unavailable' ? { state: 'free-unavailable' } : {}),
        image: imageSettings.apiKey ? 'configured' : 'key-missing',
        ...(lastDiagnostic ? { lastFailure: lastDiagnostic } : {}),
      });
    }
    if (req.method === 'POST' && path === `${prefix}/art`) return startArt(req, json);
    const artJob = path?.startsWith(`${prefix}/art/`) ? path.slice(`${prefix}/art/`.length) : null;
    if (artJob && (req.method === 'GET' || req.method === 'DELETE'))
      return askArt(artJob, req.method, json);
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
      const conversation = parsed.data.site
        ? null
        : await converse(parsed.data, settings, controller.signal, send);
      if (parsed.data.site || conversation?.task === 'site') {
        if (!res.headersSent) begin();
        const made = await siteFromConversation(
          parsed.data,
          controller.signal,
          (step, detail) => {
            phase = step;
            write({
              type: 'data-site-progress',
              data: { phase: step, ...detail },
              transient: true,
            });
          },
          (concept) => write({ type: 'data-site-concept', data: concept, transient: true }),
        );
        if (controller.signal.aborted) return;
        lastFailure = null;
        lastDiagnostic = null;
        write({ type: 'text-start', id: 'answer' });
        write({ type: 'text-delta', id: 'answer', delta: made.text });
        write({ type: 'text-end', id: 'answer' });
        if (made.kind === 'questions')
          write({ type: 'data-site-questions', data: { questions: made.questions } });
        else write({ type: 'data-site-proposal', id: made.proposal.id, data: made.proposal });
        write({ type: 'finish', finishReason: 'stop' });
        res.end('data: [DONE]\n\n');
        return;
      }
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
