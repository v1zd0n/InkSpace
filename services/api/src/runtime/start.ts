import {
  buildRuntime,
  cloudflareTurnstile,
  contactFormModule,
  createModuleRegistry,
  visitsModule,
  createRateLimiter,
  fakeTurnstile,
  type Mailer,
  type ModuleRegistry,
} from '@ssb/runtime';
import type { FastifyInstance } from 'fastify';

import type { Database } from '../db/client.js';
import type { NotifyWebhooks } from '../webhooks/webhooks.js';
import { databaseModuleStore, databaseSiteDirectory } from './sites.js';

export interface SiteRuntimeOptions {
  db: Database;
  /** How owners get the messages (printed to the log until a real email provider is set up). */
  mailer: Mailer;
  manageToken: string;
  /** Cloudflare Turnstile's secret; without it sites cannot turn Turnstile on. */
  turnstileSecret?: string;
  /** Behind a proxy in production, so the visitor's address comes from X-Forwarded-For. */
  trustProxy?: boolean;
  logger?: boolean;
  /** Tells the site's webhooks about each contact form message. */
  notify?: NotifyWebhooks;
}

/**
 * The runtime of published sites (services/runtime) on the API's database: it finds sites by
 * the keys publishing gave them and keeps what visitors send in `module_records`.
 */
/**
 * The feature modules of published sites. The API uses the same list for the Management tab's
 * catalog; there the mailer is never used, since visitors only reach the runtime.
 */
export function siteModuleRegistry(mailer: Mailer = { send: async () => {} }): ModuleRegistry {
  return createModuleRegistry([contactFormModule({ mailer }), visitsModule()]);
}

export function buildSiteRuntime(options: SiteRuntimeOptions): Promise<FastifyInstance> {
  return buildRuntime({
    registry: siteModuleRegistry(options.mailer),
    store: databaseModuleStore(options.db, (siteId, moduleId, collection, record) => {
      if (moduleId === 'contact-form' && collection === 'submissions') {
        const { id, createdAt, data } = record;
        void options.notify?.(siteId, 'form-submitted', {
          ...(data as Record<string, unknown>),
          id,
          receivedAt: createdAt.toISOString(),
        });
      }
    }),
    sites: databaseSiteDirectory(options.db),
    turnstile: options.turnstileSecret
      ? cloudflareTurnstile({ secret: options.turnstileSecret })
      : fakeTurnstile(),
    rateLimit: createRateLimiter({ limit: 30, windowMs: 60_000 }),
    manageToken: options.manageToken,
    trustProxy: options.trustProxy ?? false,
    logger: options.logger ?? true,
  });
}
