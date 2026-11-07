import { contactFormModule } from './features/contact-form.js';
import { consoleMailer } from './features/mailer.js';
import { createModuleRegistry } from './modules/registry.js';
import { memoryModuleStore } from './modules/store.js';
import { createRateLimiter } from './server/rate-limit.js';
import { buildRuntime } from './server/server.js';
import { memorySiteDirectory, type RuntimeSite } from './server/sites.js';
import { fakeTurnstile } from './server/turnstile.js';

/** A fixed key, so the commands in SPEC.md work every time. */
export const DEV_SITE_KEY = `site_${'demo'.padEnd(22, '0')}`;

/**
 * The runtime for trying it locally: everything in memory, one demo site with the contact
 * form on, emails printed instead of sent, Turnstile off.
 */
export async function devRuntime({
  log = console.log,
  manageToken = process.env.RUNTIME_MANAGE_TOKEN || 'dev-manage-token',
}: { log?: (line: string) => void; manageToken?: string } = {}) {
  const site: RuntimeSite = {
    siteId: 'demo',
    key: DEV_SITE_KEY,
    origins: ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'],
    turnstile: false,
    modules: {
      'contact-form': { enabled: true, settings: { recipient: 'owner@example.bg' } },
    },
  };
  const app = await buildRuntime({
    registry: createModuleRegistry([contactFormModule({ mailer: consoleMailer(log) })]),
    store: memoryModuleStore(),
    sites: memorySiteDirectory([site]),
    turnstile: fakeTurnstile(),
    rateLimit: createRateLimiter({ limit: 30, windowMs: 60_000 }),
    manageToken,
    logger: false,
  });
  return { app, site, manageToken };
}
