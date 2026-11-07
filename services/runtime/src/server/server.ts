import { createHash, timingSafeEqual } from 'node:crypto';

import fastifyFormbody from '@fastify/formbody';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';

import { dispatch } from '../modules/dispatch.js';
import type { ModuleRegistry } from '../modules/registry.js';
import type { HttpMethod, ModuleResponse, ModuleStore } from '../modules/types.js';
import { backAddress, formAnswerPage } from './formPage.js';
import type { RateLimiter } from './rate-limit.js';
import { isSiteKey, type RuntimeSite, type SiteDirectory } from './sites.js';
import type { TurnstileVerifier } from './turnstile.js';

export interface RuntimeOptions {
  registry: ModuleRegistry;
  store: ModuleStore;
  sites: SiteDirectory;
  turnstile: TurnstileVerifier;
  rateLimit: RateLimiter;
  logger?: boolean;
  /** Behind a proxy, so the visitor's address comes from X-Forwarded-For. */
  trustProxy?: boolean;
  /**
   * The service token the API sends to reach the owner endpoints (`/manage/...`), from `.env`
   * (`RUNTIME_MANAGE_TOKEN`). The API checks the owner's session and role first.
   */
  manageToken: string;
}

/** The hidden field real people leave empty; the contact form block adds it (see SPEC.md). */
export const HONEYPOT_FIELD = 'website';
export const TURNSTILE_FIELD = 'cf-turnstile-response';

const methods = new Set<HttpMethod>(['GET', 'POST', 'PUT', 'DELETE']);

const digest = (text: string) => createHash('sha256').update(text).digest();

function sendAnswer(reply: FastifyReply, answer: ModuleResponse) {
  for (const [name, value] of Object.entries(answer.headers ?? {})) reply.header(name, value);
  return reply.code(answer.status).send(answer.body);
}

/** A text body read as JSON, or nothing when it is not JSON. */
export function jsonOrNothing(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function corsHeaders(reply: FastifyReply, origin: string) {
  reply.header('access-control-allow-origin', origin);
  reply.header('vary', 'Origin');
}

/**
 * The public server for published sites: `/sites/<site key>/m/<module id>/<path>` runs a module
 * endpoint. Every request is checked in this order: known site key, allowed origin (CORS),
 * rate limit per address and site, then for posts the honeypot and Turnstile.
 */
export async function buildRuntime(options: RuntimeOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? true,
    trustProxy: options.trustProxy ?? false,
    bodyLimit: 64 * 1024,
  });
  await app.register(fastifyFormbody);

  app.get('/health', async () => ({ status: 'ok' }));

  const findSite = async (key: string): Promise<RuntimeSite | null> =>
    isSiteKey(key) ? options.sites.findByKey(key) : null;

  app.options<{ Params: { key: string } }>('/sites/:key/m/*', async (request, reply) => {
    const site = await findSite(request.params.key);
    const origin = request.headers.origin;
    if (!site || !origin || !site.origins.includes(origin)) {
      return reply.code(403).send({ code: 'origin_not_allowed' });
    }
    corsHeaders(reply, origin);
    reply.header('access-control-allow-methods', 'GET, POST, PUT, DELETE');
    reply.header('access-control-allow-headers', 'content-type');
    reply.header('access-control-max-age', '600');
    return reply.code(204).send();
  });

  app.route<{ Params: { key: string; '*': string } }>({
    method: ['GET', 'POST', 'PUT', 'DELETE'],
    url: '/sites/:key/m/*',
    async handler(request, reply) {
      const site = await findSite(request.params.key);
      // A plain HTML form (a published site without JavaScript) gets a page, not JSON.
      const formPost =
        request.method === 'POST' &&
        (request.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded');
      const answer = (status: number, body: unknown) => {
        if (!formPost) return reply.code(status).send(body);
        const back = backAddress(request.headers.referer, site?.origins ?? []);
        return reply
          .code(status)
          .type('text/html; charset=utf-8')
          .send(formAnswerPage(status, site?.language ?? 'bg', back));
      };
      if (!site) return answer(404, { code: 'not_found' });

      // A browser always names the page's origin on cross-site calls and posts; requests
      // without one (curl, servers) are not protected by CORS anyway.
      const origin = request.headers.origin;
      if (origin) {
        if (!site.origins.includes(origin)) {
          return answer(403, { code: 'origin_not_allowed' });
        }
        corsHeaders(reply, origin);
      }

      const limit = options.rateLimit.hit(`${request.ip} ${site.key}`);
      if (!limit.allowed) {
        reply.header('retry-after', String(limit.retryAfterSeconds));
        return answer(429, { code: 'rate_limited' });
      }

      const [moduleId = '', ...rest] = request.params['*'].split('/');
      const method = request.method as HttpMethod;
      let body: unknown = request.body;

      if (method === 'POST' || method === 'PUT') {
        // navigator.sendBeacon sends JSON as text/plain (so the browser needs no preflight).
        if (typeof body === 'string') body = jsonOrNothing(body);
        const fields = { ...(body && typeof body === 'object' ? body : {}) } as Record<
          string,
          unknown
        >;
        const honeypot = fields[HONEYPOT_FIELD];
        const token = fields[TURNSTILE_FIELD];
        delete fields[HONEYPOT_FIELD];
        delete fields[TURNSTILE_FIELD];
        // A bot filled the field people never see: answer like a success, keep nothing.
        if (typeof honeypot === 'string' && honeypot.trim() !== '') {
          return answer(200, { ok: true });
        }
        if (site.turnstile) {
          const passed =
            typeof token === 'string' && (await options.turnstile.verify(token, request.ip));
          if (!passed) return answer(400, { code: 'spam_check_failed' });
        }
        body = fields;
      }

      if (!methods.has(method)) return answer(404, { code: 'not_found' });
      const result = await dispatch(options.registry, options.store, site, {
        moduleId,
        method,
        path: `/${rest.join('/')}`,
        body,
        headers: request.headers as Record<string, string | undefined>,
        query: request.query as Record<string, string | undefined>,
      });
      if (formPost) return answer(result.status, result.body);
      return sendAnswer(reply, result);
    },
  });

  // Owner endpoints: only the API reaches them, with the service token, after it has checked
  // the owner's session and role. Sites are found by id here, not by their public key.
  if (!options.manageToken) throw new Error('The runtime needs a manage token.');
  const expected = digest(`Bearer ${options.manageToken}`);
  await app.register(async (manage) => {
    manage.addHook('onRequest', async (request, reply) => {
      const given = digest(request.headers.authorization ?? '');
      if (!timingSafeEqual(given, expected)) {
        return reply.code(401).send({ code: 'unauthorized' });
      }
    });

    manage.get<{ Params: { siteId: string }; Querystring: { language?: string } }>(
      '/manage/sites/:siteId/modules',
      async (request, reply) => {
        const site = await options.sites.findById(request.params.siteId);
        if (!site) return reply.code(404).send({ code: 'not_found' });
        const language = request.query.language === 'en' ? 'en' : 'bg';
        return { items: options.registry.catalog(language, site) };
      },
    );

    manage.get<{ Params: { siteId: string; moduleId: string } }>(
      '/manage/sites/:siteId/panels/:moduleId',
      async (request, reply) => {
        const site = await options.sites.findById(request.params.siteId);
        const data =
          site && (await options.registry.panelData(request.params.moduleId, site, options.store));
        if (!data) return reply.code(404).send({ code: 'not_found' });
        return data;
      },
    );

    manage.route<{ Params: { siteId: string; '*': string } }>({
      method: ['GET', 'POST', 'PUT', 'DELETE'],
      url: '/manage/sites/:siteId/m/*',
      async handler(request, reply) {
        const site = await options.sites.findById(request.params.siteId);
        if (!site) return reply.code(404).send({ code: 'not_found' });
        const [moduleId = '', ...rest] = request.params['*'].split('/');
        const answer = await dispatch(options.registry, options.store, site, {
          moduleId,
          method: request.method as HttpMethod,
          path: `/${rest.join('/')}`,
          body: request.body,
          query: request.query as Record<string, string | undefined>,
          scope: 'manage',
        });
        return sendAnswer(reply, answer);
      },
    });
  });

  return app;
}
