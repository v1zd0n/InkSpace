import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { s3Storage } from './media/storage.js';
import { startPostScheduler } from './posts/schedule.js';
import { refreshSite, subdomainPublisher } from './publishing/publish.js';
import { httpVision } from './sketch/vision.js';

// `pnpm --filter @ssb/api dev` (restarts on changes) or `start`.
const config = loadConfig();
const database = createDatabase(config.databaseUrl);
const storage = s3Storage(config.storage);
const publisher = subdomainPublisher(config.sites);
const app = await buildApp({
  db: database.db,
  storage,
  secureCookies: config.secureCookies,
  studioUrl: config.studioUrl,
  supabase: config.supabaseUrl
    ? { url: config.supabaseUrl }
    : config.supabaseStandIn
      ? 'stand-in'
      : null,
  publishing: {
    publisher,
    serve: config.sites.serve ? config.sites : null,
  },
  vision: httpVision({ url: config.visionUrl }),
});

// Scheduled blog posts go online by themselves when their time comes.
const scheduler = startPostScheduler({
  db: database.db,
  refreshSite: (projectId) => refreshSite({ db: database.db, storage, publisher }, projectId),
  onError: (error, projectId) =>
    app.log.error({ err: error, projectId }, 'a scheduled post could not go online'),
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    scheduler.stop();
    void app.close().then(database.close);
  });
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`API docs: http://${config.host}:${config.port}/api/docs`);
