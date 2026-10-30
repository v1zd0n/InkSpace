import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { type AssistantSettings, assistantSettings } from '@ssb/agent';

export interface Config {
  databaseUrl: string;
  host: string;
  port: number;
  /** Session cookies only over HTTPS. On in production; local development uses plain HTTP. */
  secureCookies: boolean;
  /** The S3-compatible file storage for uploads (RustFS in docker-compose.yml). */
  storage: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
  };
  /**
   * The assistant's model: `ASSISTANT_PROVIDER` (claude or gemini) with its key
   * (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) and `ASSISTANT_MODEL`; null without a key, and it
   * answers 503.
   */
  assistant: AssistantSettings | null;
}

/** The repository's .env (from .env.example), shared with docker compose. */
const rootEnvFile = fileURLToPath(new URL('../../../.env', import.meta.url));
let envFileLoaded = false;

/** Loads the root .env once. Variables that are already set (e.g. in CI) win over the file. */
function loadRootEnvFile(): void {
  if (envFileLoaded) return;
  envFileLoaded = true;
  if (existsSync(rootEnvFile)) process.loadEnvFile(rootEnvFile);
}

/** Reads the API settings from the environment (by default process.env plus the root .env). */
export function loadConfig(env?: Record<string, string | undefined>): Config {
  if (!env) {
    loadRootEnvFile();
    env = process.env;
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env in the repository root.');
  }
  const storage = {
    // 127.0.0.1, not localhost: on Windows localhost may reach another program on port 9000.
    endpoint: env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
    region: env.S3_REGION ?? 'us-east-1',
    accessKeyId: env.S3_ACCESS_KEY ?? '',
    secretAccessKey: env.S3_SECRET_KEY ?? '', // gitleaks:allow (read from .env, not a secret)
    bucket: env.S3_BUCKET ?? 'ssb-assets',
  };
  return {
    databaseUrl,
    storage,
    assistant: assistantSettings(env),
    host: env.API_HOST ?? '127.0.0.1',
    port: Number(env.API_PORT ?? 3000),
    secureCookies: env.NODE_ENV === 'production',
  };
}

/** The address of the test database: the same server, the database name with `_test` added. */
export function testDatabaseUrl(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-z0-9_]+$/i.test(name)) {
    throw new Error(`The database name "${name}" must contain only letters, digits and _.`);
  }
  url.pathname = `/${name.endsWith('_test') ? name : `${name}_test`}`;
  return url.toString();
}
