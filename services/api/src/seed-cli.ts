import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seed, seedAccount } from './seed.js';

// `pnpm --filter @ssb/api db:seed`: migrates the database, then adds the test account.
const { db, close } = createDatabase(loadConfig().databaseUrl);
try {
  await runMigrations(db);
  await seed(db);
  console.log('Test account (a user, owner of the site "Пекарна „Слънце“"):');
  console.log(`  ${seedAccount.email}  ${seedAccount.password}`);
} finally {
  await close();
}
