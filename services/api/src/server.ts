import { consoleMailer } from '@ssb/runtime';

import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { s3Storage } from './media/storage.js';
import { subdomainPublisher } from './publishing/publish.js';
import { buildSiteRuntime } from './runtime/start.js';

// `pnpm --filter @ssb/api dev` (restarts on changes) or `start`.
const config = loadConfig();
const database = createDatabase(config.databaseUrl);
const storage = s3Storage(config.storage);
const app = await buildApp({
  db: database.db,
  storage,
  secureCookies: config.secureCookies,
  supabase: config.supabaseUrl
    ? { url: config.supabaseUrl }
    : config.supabaseStandIn
      ? 'stand-in'
      : null,
  publishing: {
    publisher: subdomainPublisher(config.sites),
    serve: config.sites.serve ? config.sites : null,
    runtimeUrl: config.runtime.publicUrl,
  },
});

// The runtime of published sites runs next to the API, on its own port and address.
const runtime = await buildSiteRuntime({
  db: database.db,
  // No email provider yet: the messages are kept, and the email to the owner goes to the log.
  mailer: consoleMailer((line) => app.log.info(line)),
  manageToken: config.runtime.manageToken,
  turnstileSecret: process.env.TURNSTILE_SECRET,
  trustProxy: config.secureCookies,
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void Promise.all([app.close(), runtime.close()]).then(database.close);
  });
}

await app.listen({ host: config.host, port: config.port });
await runtime.listen({ host: config.host, port: config.runtime.port });
app.log.info(`API docs: http://${config.host}:${config.port}/api/docs`);
app.log.info(`Runtime of published sites: ${config.runtime.publicUrl}`);
