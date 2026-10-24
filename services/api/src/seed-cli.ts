import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seed, seedAccounts } from './seed.js';

// `pnpm --filter @ssb/api db:seed`: migrates the database, then adds the test accounts.
const { db, close } = createDatabase(loadConfig().databaseUrl);
try {
  await runMigrations(db);
  await seed(db);
  console.log('Test accounts (all in the project "Пекарна „Слънце“"):');
  for (const { role, email, password } of seedAccounts) {
    console.log(`  ${role.padEnd(6)}  ${email}  ${password}`);
  }
} finally {
  await close();
}
