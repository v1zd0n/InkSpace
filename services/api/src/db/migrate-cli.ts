import { loadConfig } from '../config.js';
import { createDatabase } from './client.js';
import { runMigrations } from './migrate.js';

// `pnpm --filter @ssb/api db:migrate`
const { db, close } = createDatabase(loadConfig().databaseUrl);
try {
  await runMigrations(db);
  console.log('Database is up to date.');
} finally {
  await close();
}
