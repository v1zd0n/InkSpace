import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { contentType, isValidSubdomain } from '@ssb/deploy';
import type { FastifyInstance } from 'fastify';

/**
 * For development: the API also serves the published sites, so `http://pekarna.localhost:3000/`
 * shows the site in `<root>/pekarna/` (browsers send every `*.localhost` to this computer). On
 * the real server a web server (Caddy, nginx) serves the folders instead.
 */
export interface ServeSitesOptions {
  /** The folder of the sites, the same as the subdomain publisher's. */
  root: string;
  /** e.g. `localhost:3000`; a request for `<name>.<baseDomain>` is a site. */
  baseDomain: string;
}

/** Where an own domain's request goes (see hosts.ts); null when the host is not one. */
export type OwnDomainResolver = (
  host: string,
) => Promise<{ site: string } | { redirect: string } | null>;

/** The site a Host header names, or null when the request is not for a site. */
export function siteOfHost(host: string | undefined, baseDomain: string): string | null {
  if (!host) return null;
  const suffix = `.${baseDomain}`.toLowerCase();
  const lower = host.toLowerCase();
  if (!lower.endsWith(suffix)) return null;
  const name = lower.slice(0, -suffix.length);
  return isValidSubdomain(name) ? name : null;
}

/**
 * The file a path asks for inside a site, as the static hosts find it: `/` → `index.html`,
 * `/za-nas` and `/za-nas/` → `za-nas/index.html`. Null for a path that tries to leave the folder.
 */
export function filesOfPath(urlPath: string): string[] | null {
  let path: string;
  try {
    path = decodeURIComponent(urlPath.split('?')[0] ?? '');
  } catch {
    return null;
  }
  const parts = path.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part === '.' || /[\\:\0]/.test(part))) return null;
  const file = parts.join('/');
  if (!file || path.endsWith('/')) return [file ? `${file}/index.html` : 'index.html'];
  return [file, `${file}/index.html`];
}

async function readIfFile(file: string): Promise<Buffer | null> {
  try {
    return (await stat(file)).isFile() ? await readFile(file) : null;
  } catch {
    return null;
  }
}

/**
 * The page for an address that shows no site: a domain still pointed at us after it was removed,
 * or a site taken offline. The same words as the sites Worker's page on Cloudflare.
 */
export function noSitePage(homeUrl: string): string {
  const home = homeUrl.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Няма такъв сайт</title><body style="font-family:system-ui;max-width:36rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1>Няма такъв сайт</h1><p>Този адрес не е на публикуван сайт в InkSpace.</p><p><a href="${home}">Направете своя сайт в InkSpace</a></p></body></html>`;
}

/**
 * Answers requests for `<name>.<baseDomain>` with the files of the published site, and with
 * `ownDomains` also the sites' own domains (`www.<name>`; `<name>` itself moves to `www.`).
 */
export function serveSites(
  app: FastifyInstance,
  { root, baseDomain }: ServeSitesOptions,
  ownDomains?: OwnDomainResolver,
): void {
  app.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host;
    let site = siteOfHost(host, baseDomain);
    if (!site && host && ownDomains) {
      const target = await ownDomains(host);
      if (target && 'redirect' in target) {
        return reply.redirect(`${target.redirect}${request.url}`, 301);
      }
      site = target?.site ?? null;
    }
    if (!site) return;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return reply.code(405).header('allow', 'GET, HEAD').send();
    }
    const folder = join(root, site);
    for (const path of filesOfPath(request.url) ?? []) {
      const bytes = await readIfFile(join(folder, ...path.split('/')));
      if (bytes) {
        // "no-cache" makes browsers ask each time, so a new publish shows at once; the ETag
        // lets them keep what did not change (a 304 without the file) instead of downloading
        // every page, font and picture again on every visit.
        const etag = etagOf(bytes);
        reply
          .header('cache-control', 'no-cache')
          .header('etag', etag)
          .header('x-content-type-options', 'nosniff');
        if (matches(request.headers['if-none-match'], etag)) return reply.code(304).send();
        return reply.code(200).header('content-type', contentType(path)).send(bytes);
      }
    }
    const notFoundPage = await readIfFile(join(folder, '404.html'));
    return reply
      .code(404)
      .header('content-type', 'text/html; charset=utf-8')
      .send(notFoundPage ?? noSitePage(homeOf(baseDomain)));
  });
}

/** A strong ETag of a file: its content's hash, so it changes exactly when the file does. */
export function etagOf(bytes: Uint8Array): string {
  return `"${createHash('sha256').update(bytes).digest('base64url').slice(0, 27)}"`;
}

/**
 * Whether an If-None-Match header names this ETag (or `*`). Weak tags count too, and so do the
 * tags a compressing proxy (Caddy's `encode`) hands out for the same file (`"…-gzip"`).
 */
export function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch
    .split(',')
    .map((tag) =>
      tag
        .trim()
        .replace(/^W\//, '')
        .replace(/-(gzip|zstd|br)"$/, '"'),
    )
    .some((tag) => tag === '*' || tag === etag);
}

/** The studio's address for the link on the "no site" page: the sites' base domain itself. */
function homeOf(baseDomain: string): string {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseDomain);
  return `${local ? 'http' : 'https'}://${baseDomain}/`;
}
