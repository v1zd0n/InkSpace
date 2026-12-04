import { randomBytes } from 'node:crypto';
import { promises as dnsPromises } from 'node:dns';

import { and, eq, ne } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { customDomains, projects } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { claimSiteName, type Publisher } from '../publishing/publish.js';
import { siteNameOf } from '../publishing/siteName.js';

/**
 * A site's own domain (Management tab → Domain): the owner names it, adds the DNS records we
 * show, and a check finds them. The TXT record proves the domain is theirs; the CNAME (or the
 * A record) sends its visitors to our server. Until then the site stays at its subdomain.
 *
 * The CNAME must reach the server that keeps the files of own domains. When our subdomains are
 * served by a proxy elsewhere (Cloudflare), a subdomain does not lead there, so `cnameTarget`
 * names a host that does (a DNS-only record for the server).
 */

export interface DnsRecord {
  type: 'A' | 'CNAME' | 'TXT';
  /** Relative to the domain: `@` is the domain itself. */
  name: string;
  value: string;
}

export interface DomainState {
  /** The site's own subdomain address (where it will be, for a site not yet published). */
  address: string;
  custom: { name: string; status: 'pending' | 'active'; records: DnsRecord[] } | null;
}

/** Looks DNS records up; an answer with no records (or no such name) is an empty list. */
export interface DomainDns {
  txt(name: string): Promise<string[]>;
  cname(name: string): Promise<string[]>;
  ipv4(name: string): Promise<string[]>;
}

/** The system's DNS, waiting at most a few seconds. */
export function systemDns(): DomainDns {
  const resolver = new dnsPromises.Resolver({ timeout: 3000, tries: 2 });
  const none = () => [] as string[];
  return {
    txt: (name) => resolver.resolveTxt(name).then((rows) => rows.map((row) => row.join('')), none),
    cname: (name) => resolver.resolveCname(name).catch(none),
    ipv4: (name) => resolver.resolve4(name).catch(none),
  };
}

export interface DomainDeps {
  db: Database;
  /** Where sites are; null when publishing is not set up (the endpoints answer 503). */
  publisher: Pick<Publisher, 'urlOf'> | null;
  /** The sites' server's IPv4 address, for the domain's own A record; none: only `www`. */
  ipv4: string | null;
  /** The host `www` points at by CNAME; none: the site's own subdomain. */
  cnameTarget?: string | null;
  dns: DomainDns;
}

/** Where the `www` of a site's own domain must point. */
export function cnameTargetOf(
  deps: Pick<DomainDeps, 'cnameTarget'>,
  publisher: Pick<Publisher, 'urlOf'>,
  siteName: string,
): string {
  return deps.cnameTarget || new URL(publisher.urlOf(siteName)).hostname;
}

const invalidName = () =>
  new HttpError(400, 'validation_failed', 'Not a domain name', { fields: { name: 'invalid' } });

const labelPattern = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/**
 * A domain as people type it ("https://www.Пекарна.бг/") as we keep it: lower case, ASCII
 * (`xn--…` for Cyrillic names), no `www.`, no address parts. Our own sites' domain and
 * `localhost` are refused.
 */
export function normalizeDomainName(text: string, sitesDomain: string): string {
  const host = text
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/[/?#].*$/, '');
  let url: URL;
  try {
    url = new URL(`https://${host}`);
  } catch {
    throw invalidName();
  }
  if (url.port || url.username || url.password) throw invalidName();
  const name = url.hostname.replace(/\.$/, '').replace(/^www\./, '');
  const labels = name.split('.');
  const top = labels.at(-1) ?? '';
  if (
    name.length > 253 ||
    labels.length < 2 ||
    !labels.every((label) => labelPattern.test(label)) ||
    !/^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(top)
  ) {
    throw invalidName();
  }
  const ours = sitesDomain.toLowerCase();
  if (name === ours || name.endsWith(`.${ours}`) || top === 'localhost') throw invalidName();
  return name;
}

const unavailable = () =>
  new HttpError(503, 'publishing_unavailable', 'Publishing is not set up on this server');

/** The domain our sites live under (`localhost:3000` → `localhost`), from a site's address. */
export function sitesDomainOf(publisher: Pick<Publisher, 'urlOf'>): string {
  return new URL(publisher.urlOf('site')).hostname.replace(/^site\./, '');
}

function publisherOf(deps: DomainDeps) {
  if (!deps.publisher) throw unavailable();
  return deps.publisher;
}

async function projectOf(db: Database, projectId: string) {
  const [row] = await db
    .select({ name: projects.name, url: projects.url, siteName: projects.siteName })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!row) throw notFound('Project');
  return row;
}

/** The records to add at the domain's DNS provider. */
export function domainRecords(token: string, targetHost: string, ipv4: string | null): DnsRecord[] {
  return [
    ...(ipv4 ? [{ type: 'A' as const, name: '@', value: ipv4 }] : []),
    { type: 'CNAME', name: 'www', value: targetHost },
    { type: 'TXT', name: '_ssb', value: `ssb-verify=${token}` },
  ];
}

async function stateOf(deps: DomainDeps, projectId: string): Promise<DomainState> {
  const publisher = publisherOf(deps);
  const project = await projectOf(deps.db, projectId);
  const address = project.url ?? publisher.urlOf(project.siteName ?? siteNameOf(project.name));
  const [domain] = await deps.db
    .select()
    .from(customDomains)
    .where(eq(customDomains.projectId, projectId));
  if (!domain || !project.siteName) return { address, custom: null };
  const target = cnameTargetOf(deps, publisher, project.siteName);
  return {
    address,
    custom: {
      name: domain.name,
      status: domain.status,
      records: domainRecords(domain.token, target, deps.ipv4),
    },
  };
}

/** The site's address and own domain (everybody on the team). */
export async function getDomain(deps: DomainDeps, userId: string, projectId: string) {
  await requireRole(deps.db, userId, projectId, 'viewer');
  return stateOf(deps, projectId);
}

/**
 * Starts using an own domain (owner only): the answer has the records to add. The site's
 * subdomain is chosen now if it was never published, since the CNAME record points at it.
 */
export async function setDomain(
  deps: DomainDeps,
  userId: string,
  projectId: string,
  text: string,
): Promise<DomainState> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'owner');
  const publisher = publisherOf(deps);
  const name = normalizeDomainName(text, sitesDomainOf(publisher));
  const [taken] = await db
    .select({ projectId: customDomains.projectId })
    .from(customDomains)
    .where(
      and(
        eq(customDomains.name, name),
        eq(customDomains.status, 'active'),
        ne(customDomains.projectId, projectId),
      ),
    );
  if (taken) throw new HttpError(409, 'domain_taken', 'Another site uses this domain');
  const project = await projectOf(db, projectId);
  if (!project.siteName) await claimSiteName(db, projectId, project.name);
  const [current] = await db
    .select()
    .from(customDomains)
    .where(eq(customDomains.projectId, projectId));
  if (current?.name !== name) {
    await db
      .insert(customDomains)
      .values({ projectId, name, token: randomBytes(16).toString('hex'), status: 'pending' })
      .onConflictDoUpdate({
        target: customDomains.projectId,
        set: {
          name,
          token: randomBytes(16).toString('hex'),
          status: 'pending',
          createdAt: new Date(),
          verifiedAt: null,
        },
      });
  }
  return stateOf(deps, projectId);
}

/** Stops using the own domain (owner only); the site stays at its subdomain. */
export async function removeDomain(deps: DomainDeps, userId: string, projectId: string) {
  await requireRole(deps.db, userId, projectId, 'owner');
  await deps.db.delete(customDomains).where(eq(customDomains.projectId, projectId));
  return stateOf(deps, projectId);
}

const sameHost = (a: string, b: string) =>
  a.toLowerCase().replace(/\.$/, '') === b.toLowerCase().replace(/\.$/, '');

/**
 * Looks the records up (editors and the owner). The domain is active while the TXT record
 * proves it and visitors reach us through `www` (CNAME) or the domain itself (A record).
 */
export async function checkDomain(
  deps: DomainDeps,
  userId: string,
  projectId: string,
  now = new Date(),
): Promise<DomainState> {
  const { db, dns, ipv4 } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const publisher = publisherOf(deps);
  const [domain] = await db
    .select()
    .from(customDomains)
    .where(eq(customDomains.projectId, projectId));
  const project = await projectOf(db, projectId);
  if (!domain || !project.siteName) return stateOf(deps, projectId);

  const target = cnameTargetOf(deps, publisher, project.siteName);
  const [txt, cname, addresses] = await Promise.all([
    dns.txt(`_ssb.${domain.name}`),
    dns.cname(`www.${domain.name}`),
    ipv4 ? dns.ipv4(domain.name) : Promise.resolve([]),
  ]);
  const proven = txt.includes(`ssb-verify=${domain.token}`);
  const reached =
    cname.some((host) => sameHost(host, target)) || (!!ipv4 && addresses.includes(ipv4));
  const status = proven && reached ? 'active' : 'pending';
  if (status !== domain.status) {
    try {
      await db
        .update(customDomains)
        .set({ status, verifiedAt: status === 'active' ? now : null })
        .where(eq(customDomains.projectId, projectId));
    } catch (error) {
      // Another site made the same domain active a moment ago (only one may have it).
      const cause = error instanceof Error ? (error.cause as { code?: string }) : undefined;
      if (cause?.code !== '23505') throw error;
      throw new HttpError(409, 'domain_taken', 'Another site uses this domain');
    }
  }
  return stateOf(deps, projectId);
}
