import { and, eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { customDomains, projects } from '../db/schema.js';
import { siteOfHost } from './serve.js';

/** What a request for an own domain gets: the site's files, or a move to its `www.` address. */
export type OwnDomainTarget = { site: string } | { redirect: string };

/** A Host header without its port and trailing dot, in lower case. */
export function hostnameOf(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

/**
 * Own domains that are active, read from the database: `www.<name>` shows the site, `<name>`
 * itself sends visitors to `https://www.<name>` (the pages' addresses use `www.`).
 */
export async function activeOwnDomains(db: Database): Promise<Map<string, string>> {
  const rows = await db
    .select({ name: customDomains.name, siteName: projects.siteName })
    .from(customDomains)
    .innerJoin(projects, eq(projects.id, customDomains.projectId))
    .where(eq(customDomains.status, 'active'));
  return new Map(rows.flatMap((row) => (row.siteName ? [[row.name, row.siteName]] : [])));
}

/** Where a host goes, given the active own domains (name → site). Null: not an own domain. */
export function ownDomainTarget(
  host: string,
  domains: ReadonlyMap<string, string>,
): OwnDomainTarget | null {
  const hostname = hostnameOf(host);
  if (hostname.startsWith('www.')) {
    const site = domains.get(hostname.slice('www.'.length));
    return site ? { site } : null;
  }
  return domains.has(hostname) ? { redirect: `https://www.${hostname}` } : null;
}

/**
 * Looks own domains up for every request without asking the database each time: the list of
 * active domains is read again when it is older than `maxAgeMs`, so a domain that becomes
 * active is served within that time.
 */
export function ownDomainLookup(
  load: () => Promise<Map<string, string>>,
  maxAgeMs = 30_000,
  now: () => number = Date.now,
): (host: string) => Promise<OwnDomainTarget | null> {
  let domains: Promise<Map<string, string>> | null = null;
  let readAt = 0;
  return async (host) => {
    if (!domains || now() - readAt >= maxAgeMs) {
      readAt = now();
      domains = load().catch((error: unknown) => {
        domains = null;
        throw error;
      });
    }
    return ownDomainTarget(host, await domains);
  };
}

/**
 * Whether the production web server may get a TLS certificate for a host (Caddy's on-demand
 * TLS asks before every new name): a published site's subdomain or an active own domain, with
 * or without `www.`, and our own names (`ownHosts`: the studio, the runtime). Anything else is refused, so nobody can make us ask for certificates for
 * names that are not ours.
 */
export async function tlsAllowed(
  db: Database,
  host: string,
  baseDomain: string,
  ownHosts: readonly string[] = [],
): Promise<boolean> {
  // The studio's and the runtime's own names: the web server may serve them on demand too.
  if (ownHosts.includes(hostnameOf(host))) return true;
  const site = siteOfHost(host, baseDomain);
  if (site) {
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.siteName, site));
    return Boolean(project);
  }
  const hostname = hostnameOf(host);
  const name = hostname.startsWith('www.') ? hostname.slice('www.'.length) : hostname;
  const [domain] = await db
    .select({ name: customDomains.name })
    .from(customDomains)
    .where(and(eq(customDomains.name, name), eq(customDomains.status, 'active')));
  return Boolean(domain);
}
