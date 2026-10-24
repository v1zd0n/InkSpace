import pg from 'pg';

import { loadConfig, testDatabaseUrl } from '../config.js';
import { createDatabase } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';

/**
 * Runs once before all tests: creates the test database next to the development database
 * (e.g. `ssb_test` next to `ssb`) if it does not exist yet, and brings it to the latest
 * migration. Tests never touch the development data.
 */
export default async function setup(): Promise<void> {
  const { databaseUrl } = loadConfig();
  const testUrl = testDatabaseUrl(databaseUrl);
  const testName = new URL(testUrl).pathname.slice(1);

  const admin = new pg.Client({ connectionString: databaseUrl });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      'The API tests need PostgreSQL. Start it with `docker compose up -d db` ' +
        '(first time: copy .env.example to .env).',
      { cause: error },
    );
  }
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [testName]);
    if (existing.rowCount === 0) {
      // A database name cannot be a query parameter; testDatabaseUrl only allows safe names.
      await admin.query(`CREATE DATABASE "${testName}"`);
    }
  } finally {
    await admin.end();
  }

  const database = createDatabase(testUrl);
  try {
    await runMigrations(database.db);
  } finally {
    await database.close();
  }
}
