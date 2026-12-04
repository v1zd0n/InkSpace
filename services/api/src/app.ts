import fastifyCookie from '@fastify/cookie';
import type { RateLimiter } from '@ssb/runtime';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';

import { authRoutes, setBearerUser } from './auth/routes.js';
import { standInAuth, supabaseAuth, type SupabaseSettings } from './auth/supabase.js';
import { sessionCookieName } from './auth/sessions.js';
import { commerceAdminRoutes, commerceWebhookRoutes } from './commerce/admin.js';
import type { Commerce } from './commerce/settings.js';
import type { Database } from './db/client.js';
import { fieldErrors, HttpError } from './errors.js';
import { feedbackRoutes } from './feedback/routes.js';
import { formRoutes } from './forms/routes.js';
import { aiRoutes } from './ai/routes.js';
import { assistantProxy } from './ai/assistant.js';
import { speechRoutes } from './ai/speech.js';
import { type AiHelper, standInHelper } from './ai/standIn.js';
import { analyticsRoutes } from './analytics/routes.js';
import { type DomainDns, systemDns } from './domains/domains.js';
import { domainRoutes } from './domains/routes.js';
import { apiKeyAccess, isApiKey } from './apiKeys/apiKeys.js';
import { apiKeyRoutes } from './apiKeys/routes.js';
import { moduleRoutes } from './modules/routes.js';
import { pageRoutes } from './pages/routes.js';
import { deleteProjectRoutes } from './projects/delete.js';
import { projectRoutes } from './projects/routes.js';
import { workspaceRoutes } from './workspace/routes.js';
import { duplicateRoutes } from './workspace/duplicate.js';
import { templateRoutes } from './templates/routes.js';
import { mediaFileRoutes, mediaRoutes } from './media/routes.js';
import type { FileStorage } from './media/storage.js';
import type { Publisher } from './publishing/publish.js';
import { postRoutes } from './posts/routes.js';
import { refreshSite } from './publishing/publish.js';
import { httpLinkChecker, type LinkChecker } from './publishing/links.js';
import type { GitHubSettings } from './publishing/githubRepository.js';
import { publishingRoutes } from './publishing/routes.js';
import { activeOwnDomains, ownDomainLookup, tlsAllowed } from './publishing/hosts.js';
import { noSitePage, serveSites, type ServeSitesOptions } from './publishing/serve.js';
import { logMailer, type Mailer } from './mail.js';
import { teamRoutes } from './team/routes.js';
import { httpsSender, type WebhookSender } from './webhooks/deliver.js';
import { webhookRoutes } from './webhooks/routes.js';
import { webhookNotifier } from './webhooks/webhooks.js';
import { healthSchema } from './schemas.js';
import { siteModuleRegistry } from './runtime/start.js';
import { sketchRoutes } from './sketch/routes.js';
import type { VisionClient } from './sketch/vision.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** The error code for an invalid body on this route; `validation_failed` by default. */
    invalidBodyCode?: string;
  }
}

export interface AppOptions {
  commerce?: Commerce | null;
  speech?: { key: string; region: string };
  assistantUrl?: string;
  db: Database;
  /** Where uploaded pictures are kept: S3 in the server, memory in tests. */
  storage: FileStorage;
  /** Send the session cookie only over HTTPS (production). */
  secureCookies?: boolean;
  /** Sends e-mail (team invitations); by default the e-mails are written to the log. */
  mailer?: Mailer;
  /** The AI helpers (page description, sketch improvement, blog texts); by default fixed rules. */
  ai?: AiHelper;
  /** Looks up own domains' DNS records; by default the system's DNS. */
  dns?: DomainDns;
  /** Sends webhooks; by default over https, to public addresses only. */
  webhookSender?: WebhookSender;
  /** Tries the links of published sites to other sites; by default public addresses only. */
  linkChecker?: LinkChecker;
  /** Where the studio is, for links in e-mails. */
  studioUrl?: string;
  /** Where reports from the accessibility statement's form are emailed; none: only kept. */
  feedbackEmail?: string | null;
  /**
   * The Supabase project whose access tokens sign people in (none: only the session cookie), or
   * in development `'stand-in'`: the studio's stand-in Supabase, whose tokens have no signature.
   */
  supabase?: SupabaseSettings | 'stand-in' | null;
  /** Where published sites go; without it the publishing endpoints answer 503. */
  publishing?: PublishingOptions | null;
  /** The service that reads photos of paper sketches; without it that endpoint answers 503. */
  vision?: VisionClient | null;
  /** How long the list of active own domains is kept before it is read again (30 s). */
  ownDomainsMaxAgeMs?: number;
  /**
   * Behind a web server (production): the visitor's address comes from its X-Forwarded-For
   * header, so limits count people, not the web server.
   */
  trustProxy?: boolean;
  /** How "Създай GitHub репо" reaches GitHub; by default the real API (a stand-in in tests). */
  github?: GitHubSettings;
  /** Counts logins and registrations per address; none: no limit (tests). */
  authAttempts?: RateLimiter | null;
  /** Counts accessibility reports per address; none: no limit (tests). */
  feedbackAttempts?: RateLimiter | null;
  logger?: boolean;
}

export interface PublishingOptions {
  publisher: Publisher;
  /** Development: also serve the published sites at `<name>.<baseDomain>` (see serve.ts). */
  serve?: ServeSitesOptions | null;
  /** The runtime's public address: published contact forms send there (see runtime/forms.ts). */
  runtimeUrl?: string | null;
  /** The sites' server's public IPv4 address, for own domains' A record (`SITES_IPV4`). */
  ipv4?: string | null;
  /** Where own domains' `www` CNAME points (`SITES_CNAME_TARGET`); none: the site's subdomain. */
  cnameTarget?: string | null;
}

const statusCodes: Record<number, string> = {
  400: 'validation_failed',
  404: 'not_found',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
};

/** Builds the API. All routes are under /api, like in docs/api/openapi.yaml. */
export async function buildApp({
  db,
  storage,
  commerce = null,
  speech,
  assistantUrl,
  secureCookies = false,
  supabase = null,
  publishing = null,
  mailer,
  webhookSender = httpsSender(),
  linkChecker = httpLinkChecker(),
  dns = systemDns(),
  ai = standInHelper(),
  studioUrl = 'http://localhost:5173',
  feedbackEmail = null,
  vision = null,
  ownDomainsMaxAgeMs = 30_000,
  trustProxy = false,
  authAttempts = null,
  github = {},
  feedbackAttempts = null,
  logger = true,
}: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger, trustProxy }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  // First, so a request for a published site never reaches the API's own routes.
  if (publishing?.serve) {
    const sites = publishing.serve;
    // The studio's and the runtime's names, which the web server serves next to the sites.
    const ownHosts = [studioUrl, publishing.runtimeUrl].flatMap((url) =>
      url ? [new URL(url).hostname] : [],
    );
    serveSites(
      app,
      sites,
      ownDomainLookup(() => activeOwnDomains(db), ownDomainsMaxAgeMs),
    );
    // The production web server asks this before it gets a certificate for a new name. Not
    // under /api, so the web server never passes it on from outside.
    app.get(
      '/internal/tls-allowed',
      {
        schema: {
          hide: true,
          querystring: z.object({ domain: z.string().min(1).max(253) }),
        },
      },
      async (request, reply) =>
        (await tlsAllowed(db, request.query.domain, sites.baseDomain, ownHosts))
          ? { allowed: true }
          : reply.code(404).send({ code: 'not_found', message: 'Not one of our sites' }),
    );
  }

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      const code =
        error.validationContext === 'body'
          ? (request.routeOptions.config.invalidBodyCode ?? 'validation_failed')
          : 'validation_failed';
      const fields = fieldErrors(
        error.validation.map(({ instancePath, message }) => ({
          path: instancePath,
          message: message ?? '',
        })),
      );
      return reply.code(400).send({
        code,
        message: `Invalid ${error.validationContext ?? 'request'}`,
        ...(code === 'validation_failed' && { fields }),
      });
    }
    if (error instanceof HttpError) return reply.code(error.statusCode).send(error.body);

    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      // Errors of Fastify itself, e.g. a body that is not JSON.
      const code =
        status === 400
          ? (request.routeOptions.config?.invalidBodyCode ?? 'validation_failed')
          : (statusCodes[status] ?? 'bad_request');
      return reply.code(status).send({ code, message: error.message });
    }
    request.log.error(error);
    return reply.code(500).send({ code: 'internal_error', message: 'Something went wrong' });
  });

  app.setNotFoundHandler((request, reply) => {
    // Outside /api only browsers come: a domain still pointed at us after it was removed from
    // its site (Caddy sends every other host here). They get a page, not the API's JSON.
    const page = !request.url.startsWith('/api') && !request.url.startsWith('/internal');
    if (page && (request.method === 'GET' || request.method === 'HEAD')) {
      return reply
        .code(404)
        .header('content-type', 'text/html; charset=utf-8')
        .header('cache-control', 'no-store')
        .send(noSitePage(studioUrl));
    }
    return reply
      .code(404)
      .send({ code: 'not_found', message: `No route ${request.method} ${request.url}` });
  });

  await app.register(fastifyCookie);

  const notify = webhookNotifier(db, webhookSender, (line) => app.log.warn(line));

  // A Supabase access token says who the request is (a token that is not valid says nobody).
  const tokens =
    supabase === 'stand-in' ? standInAuth(db) : supabase ? supabaseAuth(db, supabase) : null;
  app.addHook('onRequest', async (request, reply) => {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;
    const token = header.slice('Bearer '.length).trim();
    // An API key of a site (`ssb_…`) reads that site only; an unknown key is nobody (401).
    if (isApiKey(token)) {
      const access = await apiKeyAccess(db, token, request.method, request.url);
      if (access.kind === 'refused') {
        return reply.code(403).send({ code: access.code, message: access.message });
      }
      if (access.kind === 'allowed') setBearerUser(request, access.user);
      return;
    }
    if (!tokens) return;
    const user = await tokens.userOf(token);
    if (user) setBearerUser(request, user);
  });

  await app.register(fastifySwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'InkSpace API',
        version: '0.15.0',
        description:
          'Generated from the Zod schemas in services/api/src/schemas.ts. The contract with ' +
          'the studio is docs/api/openapi.yaml; a test checks that every endpoint there exists.',
        license: { name: 'GPL-3.0-only', identifier: 'GPL-3.0-only' },
      },
      tags: [
        { name: 'auth', description: 'Accounts and the session.' },
        { name: 'projects', description: 'Sites a user builds. One project is one website.' },
        { name: 'pages', description: 'Pages, the operations that change them, and versions.' },
        { name: 'media', description: 'Pictures uploaded for a site.' },
        { name: 'forms', description: "The site's contact forms and their messages." },
        { name: 'analytics', description: 'Visits of the published site.' },
        { name: 'domain', description: "The site's own domain." },
        { name: 'modules', description: 'Features of the site that need a server.' },
        { name: 'advanced', description: 'API keys and webhooks, for programmers.' },
        { name: 'team', description: 'People who work on a site, and invitations.' },
        { name: 'blog', description: "The posts of the site's blog." },
        { name: 'sketch', description: 'Helpers for drawing a page.' },
        { name: 'assistant', description: 'AI helpers for writing and describing pages.' },
        {
          name: 'feedback',
          description: 'Reports from people about the studio, e.g. an accessibility problem.',
        },
      ],
      components: {
        securitySchemes: {
          sessionCookie: { type: 'apiKey', in: 'cookie', name: sessionCookieName },
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description:
              'The access token of a Supabase session of the project, or an API key of a ' +
              "site (`ssb_…`), which may only read (GET) that site's endpoints.",
          },
        },
      },
      security: [{ bearerAuth: [] }, { sessionCookie: [] }],
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  await app.register(fastifySwaggerUi, { routePrefix: '/api/docs' });

  await app.register(
    async (api) => {
      api.get(
        '/health',
        {
          schema: {
            tags: ['health'],
            operationId: 'health',
            summary: 'Whether the API and its database are up',
            security: [],
            response: { 200: healthSchema, 503: healthSchema },
          },
        },
        async (_request, reply) => {
          try {
            await db.execute(sql`SELECT 1`);
            return { status: 'ok' as const, database: 'ok' as const };
          } catch {
            return reply.code(503).send({ status: 'error', database: 'down' });
          }
        },
      );

      api.get('/openapi.json', { schema: { hide: true } }, () => app.swagger());

      await api.register(authRoutes, { db, secureCookies, attempts: authAttempts });
      await api.register(projectRoutes, { db });
      await api.register(commerceAdminRoutes, { db, storage, commerce, studioUrl });
      if (commerce) await api.register(commerceWebhookRoutes, { db, commerce });
      await api.register(workspaceRoutes, { db });
      await api.register(duplicateRoutes, { db, storage });
      await api.register(templateRoutes, { db, storage, warn: (line) => app.log.warn(line) });
      await api.register(deleteProjectRoutes, {
        db,
        storage,
        publisher: publishing?.publisher ?? null,
        warn: (line) => app.log.warn(line),
      });
      await api.register(pageRoutes, { db });
      await api.register(analyticsRoutes, { db });
      await api.register(apiKeyRoutes, { db });
      await api.register(webhookRoutes, { db });
      await api.register(moduleRoutes, { db, registry: siteModuleRegistry() });
      await api.register(domainRoutes, {
        db,
        publisher: publishing?.publisher ?? null,
        ipv4: publishing?.ipv4 ?? null,
        cnameTarget: publishing?.cnameTarget ?? null,
        dns,
      });
      await api.register(mediaRoutes, { db, storage });
      await api.register(formRoutes, { db });
      const mail = mailer ?? logMailer((line) => app.log.info(line));
      await api.register(teamRoutes, { db, mailer: mail, studioUrl });
      await api.register(feedbackRoutes, {
        db,
        mailer: mail,
        feedbackEmail,
        warn: (line) => app.log.warn(line),
        attempts: feedbackAttempts,
      });
      await api.register(postRoutes, {
        db,
        refreshSite: publishing
          ? (projectId) =>
              refreshSite(
                {
                  db,
                  storage,
                  publisher: publishing.publisher,
                  runtimeUrl: publishing.runtimeUrl ?? null,
                },
                projectId,
              )
          : null,
      });
      await api.register(sketchRoutes, { db, vision });
      await api.register(aiRoutes, { db, ai });
      await api.register(speechRoutes, { db, settings: speech });
      if (assistantUrl) await api.register(assistantProxy, { db, upstream: assistantUrl });
      await api.register(publishingRoutes, {
        db,
        storage,
        publisher: publishing?.publisher ?? null,
        runtimeUrl: publishing?.runtimeUrl ?? null,
        notify,
        links: linkChecker,
        github,
      });
    },
    { prefix: '/api' },
  );

  // Pictures are public, like the sites that show them, and keep the studio's /media/ address.
  await app.register(mediaFileRoutes, { storage });

  return app;
}
