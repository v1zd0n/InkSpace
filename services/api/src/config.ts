import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { fileURLToPath } from 'node:url';

import type { SmtpSettings } from '@ssb/runtime';

export interface Config {
  databaseUrl: string;
  host: string;
  port: number;
  /** Session cookies only over HTTPS. On in production; local development uses plain HTTP. */
  secureCookies: boolean;
  /** The Supabase project whose access tokens sign people in (null: only the session cookie). */
  supabaseUrl: string | null;
  /** Where the studio is, for links in e-mails (invitations to a team). */
  studioUrl: string;
  /** Where reports from the accessibility statement's form are emailed (null: only kept). */
  feedbackEmail: string | null;
  /** The SMTP server that sends our email; null: emails are written to the log instead. */
  mail: SmtpSettings | null;
  /**
   * Development without a Supabase project: trust the tokens of the studio's stand-in Supabase
   * (`SUPABASE_STAND_IN=true`, for the studio against the real API). Never in production.
   */
  supabaseStandIn: boolean;
  /** The S3-compatible file storage for uploads (RustFS in docker-compose.yml). */
  storage: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
  };
  /** The service that reads photos of paper sketches (services/vision). */
  visionUrl: string;
  /** Published sites: `<root>/<name>/` is the site at `<scheme>://<name>.<baseDomain>/`. */
  sites: {
    root: string;
    baseDomain: string;
    scheme: 'https' | 'http';
    /** The API serves the sites itself (development); a web server does it in production. */
    serve: boolean;
    /** The public IPv4 address of the sites' server, for own domains' A records (`SITES_IPV4`). */
    ipv4: string | null;
    /**
     * A name that leads straight to the sites' server, not through a proxy, for own domains'
     * `www` CNAME (`SITES_CNAME_TARGET`); none: the site's own subdomain.
     */
    cnameTarget: string | null;
    /**
     * The sites Worker on Cloudflare (`SITES_CLOUDFLARE_URL`, `SITES_CLOUDFLARE_TOKEN`): with it,
     * our subdomains are served by Cloudflare; the files are still kept in `root` for own domains.
     */
    cloudflare: { deployUrl: string; token: string } | null;
  };
  /**
   * The runtime of published sites (services/runtime), started by the API next to itself: the
   * port it listens on, its public address (what published forms send to) and the service
   * token for its owner endpoints.
   */
  runtime: {
    port: number;
    publicUrl: string;
    manageToken: string;
  };
}

/** Where published sites are kept by default: `.sites/` in the repository (ignored by git). */
const defaultSitesRoot = fileURLToPath(new URL('../../../.sites', import.meta.url));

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
  const supabaseStandIn = env.SUPABASE_STAND_IN === 'true';
  if (supabaseStandIn && env.NODE_ENV === 'production') {
    // Anyone can make a stand-in token: in production that would let anyone in as anyone.
    throw new Error('SUPABASE_STAND_IN is for development only. Remove it in production.');
  }
  const port = Number(env.API_PORT ?? 3000);
  const runtimePort = Number(env.RUNTIME_PORT ?? 3002);
  // Browsers send every *.localhost to this computer, so sites work locally with no set-up.
  const baseDomain = env.SITES_DOMAIN || `localhost:${port}`;
  const local = /^localhost(:\d+)?$/.test(baseDomain);
  return {
    databaseUrl,
    storage,
    visionUrl: (env.VISION_URL || `http://127.0.0.1:${env.VISION_PORT ?? 8000}`).replace(
      /\/+$/,
      '',
    ),
    sites: {
      root: env.SITES_ROOT || defaultSitesRoot,
      baseDomain,
      scheme: env.SITES_SCHEME === 'http' || (!env.SITES_SCHEME && local) ? 'http' : 'https',
      serve: env.SITES_SERVE ? env.SITES_SERVE === 'true' : env.NODE_ENV !== 'production',
      ipv4: sitesIpv4(env.SITES_IPV4),
      cnameTarget: sitesCnameTarget(env.SITES_CNAME_TARGET),
      cloudflare: sitesCloudflare(env),
    },
    runtime: {
      port: runtimePort,
      publicUrl: (env.RUNTIME_URL || `http://127.0.0.1:${runtimePort}`).replace(/\/+$/, ''),
      // A random token when none is set: only this process then knows it, which is enough while
      // the API is the runtime's only caller.
      manageToken: env.RUNTIME_MANAGE_TOKEN || randomBytes(24).toString('base64url'),
    },
    host: env.API_HOST ?? '127.0.0.1',
    port,
    secureCookies: env.NODE_ENV === 'production',
    // The studio's own setting is the same project.
    supabaseUrl: env.SUPABASE_URL || env.VITE_SUPABASE_URL || null,
    studioUrl: (env.STUDIO_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    feedbackEmail: env.FEEDBACK_EMAIL?.trim() || null,
    mail: smtpSettings(env),
    supabaseStandIn,
  };
}

/** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`; none without a host. */
function smtpSettings(env: Record<string, string | undefined>): SmtpSettings | null {
  const host = env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(env.SMTP_PORT?.trim() || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`SMTP_PORT must be a port number, not "${env.SMTP_PORT}".`);
  }
  const from = env.MAIL_FROM?.trim();
  if (!from) {
    throw new Error('Set MAIL_FROM (e.g. "InkSpace <no-reply@example.bg>") with SMTP_HOST.');
  }
  return {
    host,
    port,
    user: env.SMTP_USER?.trim() || null,
    password: env.SMTP_PASSWORD || null,
    from,
  };
}

/** The sites Worker's deploy address and token: both, or neither. */
function sitesCloudflare(
  env: Record<string, string | undefined>,
): { deployUrl: string; token: string } | null {
  const deployUrl = env.SITES_CLOUDFLARE_URL?.trim().replace(/\/+$/, '');
  const token = env.SITES_CLOUDFLARE_TOKEN?.trim();
  if (!deployUrl && !token) return null;
  if (!deployUrl || !token) {
    throw new Error('Set both SITES_CLOUDFLARE_URL and SITES_CLOUDFLARE_TOKEN, or neither.');
  }
  if (!/^https:\/\//.test(deployUrl)) {
    throw new Error(`SITES_CLOUDFLARE_URL must be an https address, not "${deployUrl}".`);
  }
  return { deployUrl, token };
}

/** `SITES_IPV4`: an IPv4 address, or nothing. */
function sitesIpv4(value: string | undefined): string | null {
  if (!value) return null;
  if (isIPv4(value.trim())) return value.trim();
  throw new Error(`SITES_IPV4 must be an IPv4 address, not "${value}".`);
}

const hostPattern = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(?:\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;

function sitesCnameTarget(value: string | undefined): string | null {
  const host = value?.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return null;
  if (hostPattern.test(host)) return host;
  throw new Error(
    `SITES_CNAME_TARGET must be a host name such as domains.example.bg, not "${value}".`,
  );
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
