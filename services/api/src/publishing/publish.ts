import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { BuildError, buildSite } from '@ssb/build';
import {
  cloudflareSitesAdapter,
  type CloudflareSitesOptions,
  DeployError,
  isValidSubdomain,
  removeCloudflareSite,
  subdomainAdapter,
  type SubdomainOptions,
  subdomainUrl,
} from '@ssb/deploy';
import type { Site } from '@ssb/schema';
import { createSiteKey, VISITS_MODULE_ID, visitBeaconScript } from '@ssb/runtime';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { iconOf } from '../projects/icon.js';
import { customDomains, media, pages, projects, publications } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import type { FileStorage } from '../media/storage.js';
import { onlinePosts } from '../posts/posts.js';
import { requireRole } from '../projects/members.js';
import { withFormActions } from '../runtime/forms.js';
import { enabledModules } from '../modules/modules.js';
import { siteNameCandidates, siteNameOf } from './siteName.js';

/** Where published sites go: their address, and putting the built files there. */
export interface Publisher {
  /** The public address of a site name, ending with `/`. */
  urlOf(siteName: string): string;
  /** Puts the files online under the site name and answers its address. */
  deploy(siteName: string, files: Map<string, string | Uint8Array>): Promise<string>;
  /** Takes the site offline (its project was deleted); nothing to do if it is not online. */
  remove(siteName: string): Promise<void>;
}

/** Our own subdomains: `<root>/<name>/` is served at `<scheme>://<name>.<baseDomain>/`. */
export function subdomainPublisher(options: SubdomainOptions): Publisher {
  const adapter = subdomainAdapter(options);
  return {
    urlOf: (siteName) => subdomainUrl(siteName, options),
    async deploy(siteName, files) {
      const result = await adapter.deploy({ site: siteName, files });
      return result.url ?? subdomainUrl(siteName, options);
    },
    async remove(siteName) {
      // Only a valid name: it is a folder name under the sites' root.
      if (!isValidSubdomain(siteName)) return;
      await rm(join(options.root, siteName), { recursive: true, force: true });
    },
  };
}

/**
 * Our subdomains served by the sites Worker on Cloudflare (infra/cloudflare/sites). The files
 * are also written to `<root>/<name>/` as with `subdomainPublisher`, so the API can still serve
 * the site's own domain (`www.<own domain>`) from this server.
 */
export function cloudflarePublisher(
  local: SubdomainOptions,
  cloudflare: Omit<CloudflareSitesOptions, 'baseDomain'>,
): Publisher {
  const options = { ...cloudflare, baseDomain: local.baseDomain };
  const onServer = subdomainPublisher(local);
  const adapter = cloudflareSitesAdapter(options);
  return {
    urlOf: (siteName) => subdomainUrl(siteName, { baseDomain: local.baseDomain }),
    async deploy(siteName, files) {
      await onServer.deploy(siteName, files);
      const result = await adapter.deploy({ site: siteName, files });
      return result.url ?? subdomainUrl(siteName, { baseDomain: local.baseDomain });
    },
    async remove(siteName) {
      await onServer.remove(siteName);
      await removeCloudflareSite(options, siteName);
    },
  };
}

export interface PublishDeps {
  db: Database;
  storage: FileStorage;
  publisher: Publisher;
  /**
   * The public address of the runtime (services/runtime). With it, published contact forms send
   * their messages there; without it they are published without an address.
   */
  runtimeUrl?: string | null;
}

/** The project's site key for the runtime, made the first time it is needed and kept. */
async function siteKeyOf(db: Database, projectId: string): Promise<string> {
  await db
    .update(projects)
    .set({ siteKey: createSiteKey() })
    .where(and(eq(projects.id, projectId), isNull(projects.siteKey)));
  const [row] = await db
    .select({ siteKey: projects.siteKey })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!row?.siteKey) throw notFound('Project');
  return row.siteKey;
}

export interface PublishResult {
  publishedAt: string;
  url: string;
}

export interface PublicationView extends PublishResult {
  id: string;
  current: boolean;
}

const invalidSite = (issues: string[]) =>
  new HttpError(400, 'invalid_site', 'The site cannot be built', { issues });

const publishFailed = () =>
  new HttpError(502, 'publish_failed', 'The site was built but could not be put online');

/** The whole site of a project as @ssb/schema has it: every page, the tokens and settings. */
export async function loadSite(db: Database, projectId: string): Promise<Site> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const rows = await db
    .select({ document: pages.document })
    .from(pages)
    .where(eq(pages.projectId, projectId))
    .orderBy(asc(pages.position), asc(pages.id));
  return {
    settings: project.settings,
    tokens: project.tokens,
    pages: rows.map((row) => row.document),
  };
}

/** True when Postgres refused a row because a unique value is taken. */
function isUniqueViolation(error: unknown): boolean {
  const codeOf = (value: unknown) =>
    typeof value === 'object' && value !== null && 'code' in value ? value.code : undefined;
  // Drizzle wraps the driver's error; its code is then on `cause`.
  const cause = error instanceof Error ? error.cause : undefined;
  return codeOf(error) === '23505' || codeOf(cause) === '23505';
}

/**
 * The project's site name: the one it has, or the first free name its own name suggests
 * ("Пекарна Роза" → pekarna-roza, pekarna-roza-2, …), kept from then on.
 */
export async function claimSiteName(db: Database, projectId: string, projectName: string) {
  const candidates = siteNameCandidates(siteNameOf(projectName));
  const taken = new Set(
    (
      await db
        .select({ siteName: projects.siteName })
        .from(projects)
        .where(inArray(projects.siteName, candidates))
    ).map((row) => row.siteName),
  );
  for (const name of candidates) {
    if (taken.has(name)) continue;
    try {
      await db.update(projects).set({ siteName: name }).where(eq(projects.id, projectId));
      return name;
    } catch (error) {
      // Another project took it a moment ago: try the next one.
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new HttpError(409, 'site_name_taken', 'No free address for this site name');
}

/**
 * Builds a site into its files, as it goes online. Only the project's own uploaded pictures go
 * in: a page that names another project's picture gets it left out with a warning, never
 * copied. `defaultUrl` is the site's address when it has no active own domain.
 */
export async function buildProjectSite(
  { db, storage, runtimeUrl }: Omit<PublishDeps, 'publisher'>,
  projectId: string,
  saved: Site,
  defaultUrl?: string,
): Promise<Map<string, string | Uint8Array>> {
  const siteKey = runtimeUrl ? await siteKeyOf(db, projectId) : null;
  const site = runtimeUrl && siteKey ? withFormActions(saved, runtimeUrl, siteKey) : saved;
  const own = await db
    .select({ fileName: media.fileName, variants: media.variants })
    .from(media)
    .where(eq(media.projectId, projectId));
  const allowed = new Set(
    own.flatMap((row) => [
      row.fileName,
      ...row.variants.map((variant) => variant.url.replace(/^\/media\//, '')),
    ]),
  );
  // With an own domain that is active, the pages' addresses (canonical, sitemap) use it.
  const [ownDomain] = await db
    .select({ name: customDomains.name })
    .from(customDomains)
    .where(and(eq(customDomains.projectId, projectId), eq(customDomains.status, 'active')));
  const counting = (await enabledModules(db, projectId)).has(VISITS_MODULE_ID);
  const icon = await iconOf(db, projectId);
  const siteUrl = ownDomain ? `https://www.${ownDomain.name}/` : defaultUrl;
  try {
    const built = await buildSite(site, {
      ...(siteUrl && { siteUrl }),
      // The blog is not part of a publication: the posts that are online now always go in.
      posts: await onlinePosts(db, projectId),
      // Every page counts its visits at the runtime (B13): no cookies, only the page's path.
      ...(runtimeUrl &&
        siteKey &&
        counting && {
          bodyEnd: visitBeaconScript(`${runtimeUrl}/sites/${siteKey}/m/${VISITS_MODULE_ID}/hit`),
        }),
      readMedia: async (name) =>
        allowed.has(name) ? ((await storage.get(name))?.bytes ?? null) : null,
      // The site's own icon, if it is still one of its pictures; else the one made from its name.
      ...(icon && allowed.has(icon) && { icon }),
    });
    return built.files;
  } catch (error) {
    if (error instanceof BuildError) throw invalidSite(error.issues);
    throw error;
  }
}

/** Builds a site and puts it online under its name; answers its address. */
async function buildAndDeploy(
  deps: PublishDeps,
  projectId: string,
  siteName: string,
  saved: Site,
): Promise<string> {
  const files = await buildProjectSite(deps, projectId, saved, deps.publisher.urlOf(siteName));
  try {
    return await deps.publisher.deploy(siteName, files);
  } catch (error) {
    if (error instanceof DeployError) throw publishFailed();
    throw error;
  }
}

/** Publishes the project as it is now: builds it, puts it online and keeps the publication. */
export async function publishProject(
  deps: PublishDeps,
  userId: string,
  projectId: string,
): Promise<PublishResult> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const siteName = project.siteName ?? (await claimSiteName(db, projectId, project.name));
  const site = await loadSite(db, projectId);
  const url = await buildAndDeploy(deps, projectId, siteName, site);
  const [publication] = await db
    .insert(publications)
    .values({ projectId, site, url, publishedBy: userId })
    .returning();
  if (!publication) throw new Error('The publication was not saved');
  await db
    .update(projects)
    .set({ publishedAt: publication.publishedAt, url, publicationId: publication.id })
    .where(eq(projects.id, projectId));
  return { publishedAt: publication.publishedAt.toISOString(), url };
}

/**
 * Builds the publication that is online again, with the blog's posts as they are now, so a post
 * that was published, scheduled or taken back shows at once. The pages stay as they were
 * published: changes not yet published do not go online this way. A site that is not online
 * is left alone.
 */
export async function refreshSite(deps: PublishDeps, projectId: string): Promise<void> {
  const { db } = deps;
  const [current] = await db
    .select({ siteName: projects.siteName, site: publications.site })
    .from(projects)
    .innerJoin(publications, eq(publications.id, projects.publicationId))
    .where(eq(projects.id, projectId));
  if (!current?.siteName) return;
  await buildAndDeploy(deps, projectId, current.siteName, current.site);
}

/** Every publication of the project, newest first; `current` is the one online now. */
export async function listPublications(
  db: Database,
  userId: string,
  projectId: string,
): Promise<PublicationView[]> {
  await requireRole(db, userId, projectId, 'viewer');
  const [project] = await db
    .select({ publicationId: projects.publicationId })
    .from(projects)
    .where(eq(projects.id, projectId));
  const rows = await db
    .select({ id: publications.id, url: publications.url, publishedAt: publications.publishedAt })
    .from(publications)
    .where(eq(publications.projectId, projectId))
    .orderBy(desc(publications.publishedAt), desc(publications.id));
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    publishedAt: row.publishedAt.toISOString(),
    current: row.id === project?.publicationId,
  }));
}

/** Puts an earlier publication online again, exactly as it was then. */
export async function restorePublication(
  deps: PublishDeps,
  userId: string,
  projectId: string,
  publicationId: string,
): Promise<PublishResult> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(publicationId)) throw notFound('Publication');
  const [publication] = await db
    .select()
    .from(publications)
    .where(and(eq(publications.id, publicationId), eq(publications.projectId, projectId)));
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!publication || !project?.siteName) throw notFound('Publication');
  const url = await buildAndDeploy(deps, projectId, project.siteName, publication.site);
  const publishedAt = new Date();
  await db
    .update(projects)
    .set({ publishedAt, url, publicationId: publication.id })
    .where(eq(projects.id, projectId));
  return { publishedAt: publishedAt.toISOString(), url };
}

/**
 * Takes the site offline: its files leave the address (and the own domain, which is served from
 * the same files), and the project says it is not online. Everything else stays: the pages, every
 * publication, the address and the own domain, so publishing again brings the site back. When the
 * host fails, the project still says the site is online, which it may still be.
 */
export async function unpublishProject(
  deps: Pick<PublishDeps, 'db' | 'publisher'>,
  userId: string,
  projectId: string,
): Promise<void> {
  const { db, publisher } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  if (!project.publicationId || !project.siteName) {
    throw new HttpError(409, 'not_published', 'The site is not online');
  }
  try {
    await publisher.remove(project.siteName);
  } catch {
    throw new HttpError(502, 'unpublish_failed', 'The host did not take the site offline');
  }
  await db
    .update(projects)
    .set({ publishedAt: null, url: null, publicationId: null })
    .where(eq(projects.id, projectId));
}
