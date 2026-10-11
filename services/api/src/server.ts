import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';

// `pnpm --filter @ssb/api dev` (restarts on changes) or `start`.
const config = loadConfig();
const database = createDatabase(config.databaseUrl);
const app = await buildApp({ db: database.db, secureCookies: config.secureCookies });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(database.close);
  });
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`API docs: http://${config.host}:${config.port}/api/docs`);
