import { consoleMailer, createRateLimiter, smtpMailer } from '@ssb/runtime';

import { buildApp } from './app.js';
import { configureCommerce } from './commerce/settings.js';
import { registerStorefront } from './commerce/storefront.js';
import { startOrderReceipts } from './commerce/receipts.js';
import { HttpError } from './errors.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { s3Storage } from './media/storage.js';
import { startPostScheduler } from './posts/schedule.js';
import { cloudflarePublisher, refreshSite, subdomainPublisher } from './publishing/publish.js';
import { buildSiteRuntime } from './runtime/start.js';
import { httpVision } from './sketch/vision.js';
import { httpsSender } from './webhooks/deliver.js';
import { webhookNotifier } from './webhooks/webhooks.js';

// `pnpm --filter @ssb/api dev` (restarts on changes) or `start`.
const config = loadConfig();
const commerce = configureCommerce(process.env, config.runtime.publicUrl);
const speechKey = process.env.AZURE_SPEECH_KEY;
const speechRegion = process.env.AZURE_SPEECH_REGION;
const database = createDatabase(config.databaseUrl);
const storage = s3Storage(config.storage);
// Our subdomains on Cloudflare's sites Worker when it is set up, else served from this server.
const publisher = config.sites.cloudflare
  ? cloudflarePublisher(config.sites, config.sites.cloudflare)
  : subdomainPublisher(config.sites);
// Without an SMTP server the emails are written to the log (development).
const mailer = config.mail ? smtpMailer(config.mail) : null;
if (commerce && process.env.STRIPE_LIVE_ENABLED === '1' && !mailer) {
  throw new Error('Live commerce requires SMTP delivery of order confirmations');
}
const app = await buildApp({
  db: database.db,
  storage,
  commerce,
  ...(speechKey && speechRegion ? { speech: { key: speechKey, region: speechRegion } } : {}),
  ...(process.env.STUDIO_ASSISTANT_URL ? { assistantUrl: process.env.STUDIO_ASSISTANT_URL } : {}),
  secureCookies: config.secureCookies,
  studioUrl: config.studioUrl,
  feedbackEmail: config.feedbackEmail,
  ...(mailer && { mailer }),
  // In production the API is behind Caddy, which names the visitor in X-Forwarded-For.
  trustProxy: config.secureCookies,
  // 20 logins or registrations per address in 15 minutes: enough for people, not for guessing.
  authAttempts: createRateLimiter({ limit: 20, windowMs: 15 * 60_000 }),
  // 5 accessibility reports per address an hour: plenty for a person, too few to flood the team.
  feedbackAttempts: createRateLimiter({ limit: 5, windowMs: 60 * 60_000 }),
  supabase: config.supabaseUrl
    ? { url: config.supabaseUrl }
    : config.supabaseStandIn
      ? 'stand-in'
      : null,
  publishing: {
    publisher,
    serve: config.sites.serve ? config.sites : null,
    runtimeUrl: config.runtime.publicUrl,
    ipv4: config.sites.ipv4,
    cnameTarget: config.sites.cnameTarget,
  },
  vision: httpVision({ url: config.visionUrl }),
});

// Scheduled blog posts go online by themselves when their time comes.
const scheduler = startPostScheduler({
  db: database.db,
  refreshSite: (projectId) =>
    refreshSite(
      { db: database.db, storage, publisher, runtimeUrl: config.runtime.publicUrl },
      projectId,
    ),
  onError: (error, projectId) =>
    app.log.error({ err: error, projectId }, 'a scheduled post could not go online'),
});

// The runtime of published sites runs next to the API, on its own port and address.
const runtime = await buildSiteRuntime({
  db: database.db,
  // The messages are kept either way; without SMTP the email to the owner goes to the log.
  mailer: mailer ?? consoleMailer((line) => app.log.info(line)),
  manageToken: config.runtime.manageToken,
  notify: webhookNotifier(database.db, httpsSender(), (line) => app.log.warn(line)),
  turnstileSecret: process.env.TURNSTILE_SECRET,
  trustProxy: config.secureCookies,
});
if (commerce) {
  runtime.register(async (storefront) => {
    storefront.setErrorHandler((error, request, reply) => {
      if (error instanceof HttpError)
        return reply.code(error.statusCode).send({ code: error.code });
      request.log.warn({ code: 'storefront_error' }, 'Storefront request failed');
      return reply.code(500).send({ code: 'storefront_error' });
    });
    registerStorefront(storefront, {
      db: database.db,
      storage,
      commerce,
      studioUrl: config.studioUrl,
      rateLimit: createRateLimiter({ limit: 12, windowMs: 60_000 }),
    });
  });
}
const stopOrderReceipts =
  commerce && mailer
    ? startOrderReceipts(database.db, mailer, commerce, () =>
        app.log.warn('Order receipt delivery failed'),
      )
    : undefined;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    scheduler.stop();
    stopOrderReceipts?.();
    void Promise.all([app.close(), runtime.close()]).then(database.close);
  });
}

await app.listen({ host: config.host, port: config.port });
await runtime.listen({ host: config.host, port: config.runtime.port });
app.log.info(`API docs: http://${config.host}:${config.port}/api/docs`);
app.log.info(`Runtime of published sites: ${config.runtime.publicUrl}`);
