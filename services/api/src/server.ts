import { registry } from '@ssb/blocks';
import { claudeAssistant } from '@ssb/agent';

import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { s3Storage } from './media/storage.js';

// `pnpm --filter @ssb/api dev` (restarts on changes) or `start`.
const config = loadConfig();
const database = createDatabase(config.databaseUrl);
const storage = s3Storage(config.storage);
const assistant = config.assistant ? claudeAssistant({ ...config.assistant, registry }) : null;
const app = await buildApp({
  db: database.db,
  storage,
  secureCookies: config.secureCookies,
  assistant,
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(database.close);
  });
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`API docs: http://${config.host}:${config.port}/api/docs`);
