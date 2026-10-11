import { defineConfig } from 'drizzle-kit';

import { loadConfig } from './src/config.js';

// `pnpm --filter @ssb/api db:generate` compares src/db/schema.ts with the migrations in
// drizzle/ and writes a new SQL migration for the difference.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: loadConfig().databaseUrl },
});
