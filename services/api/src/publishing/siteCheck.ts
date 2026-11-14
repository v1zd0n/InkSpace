import { type CheckKind, checkBuiltSite } from '@ssb/build';
import type { Block, Page } from '@ssb/schema';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { projects, publications } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import type { FileStorage } from '../media/storage.js';
import { requireRole } from '../projects/members.js';
import type { LinkChecker } from './links.js';
import { buildProjectSite } from './publish.js';

export type SiteCheckKind = CheckKind | 'brokenExternal' | 'uncheckedExternal';

/** One thing the check found, with the way to it in the editor when there is one. */
export interface SiteCheckProblem {
  kind: SiteCheckKind;
  level: 'must' | 'should';
  /** Where it is on the published site (`/`, `/za-nas/`, `/blog/…/`, `/404.html`). */
  address: string;
  /** The page of the site it is on; none for the blog's and the "not found" pages. */
  pageId?: string;
  pageTitle?: string;
  /** The block that holds the link or picture, when it can be told. */
  blockId?: string;
  /** The link or picture, the title shared, or the size in bytes. */
  detail?: string;
}

/** "Проверка на публикувания сайт": the last check of the publication that is online. */
export interface SiteCheckReport {
  checkedAt: string;
  /** The address that was checked. */
  url: string;
  pages: number;
  bytes: number;
  problems: SiteCheckProblem[];
  /** How many links to other sites were tried, and how many were left (over the limit). */
  externalChecked: number;
  externalSkipped: number;
}

export interface SiteCheckDeps {
  db: Database;
  storage: FileStorage;
  runtimeUrl?: string | null;
  links: LinkChecker;
}

/** At most this many links to other sites are tried, this many at a time. */
const MAX_EXTERNAL = 40;
const AT_ONCE = 4;

const notPublished = () =>
  new HttpError(409, 'not_published', 'The site is not online, so there is nothing to check');

/** Where a file of the built site is opened in a browser: `za-nas/index.html` → `/za-nas/`. */
export function addressOf(path: string): string {
  return `/${path.replace(/(^|\/)index\.html$/, '$1')}`;
}

function* blocksOf(block: Block): Generator<Block> {
  yield block;
  for (const child of block.children) yield* blocksOf(child);
}

/** The first block of a page whose settings hold this text (a link or a picture). */
export function blockHolding(page: Page, text: string): string | undefined {
  if (!text) return undefined;
  for (const block of blocksOf(page.root)) {
    if (block === page.root) continue;
    if (JSON.stringify(block.props).includes(text)) return block.id;
  }
  return undefined;
}

/** Tries the links, a few at a time, and keeps their answers in order. */
async function tryAll<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  return results;
}

/**
 * Checks the site that is online now: builds its publication again (exactly as it went online),
 * reads the files (`checkBuiltSite` of `@ssb/build`), tries the links to other sites, ties each
 * problem to its page and block, and keeps the report with the publication. Editors and owners.
 */
export async function runSiteCheck(
  { db, storage, runtimeUrl = null, links }: SiteCheckDeps,
  userId: string,
  projectId: string,
): Promise<SiteCheckReport> {
  await requireRole(db, userId, projectId, 'editor');
  const [project] = await db
    .select({ publicationId: projects.publicationId })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  if (!project.publicationId) throw notPublished();
  const [publication] = await db
    .select()
    .from(publications)
    .where(eq(publications.id, project.publicationId));
  if (!publication) throw notPublished();

  const files = await buildProjectSite(
    { db, storage, runtimeUrl },
    projectId,
    publication.site,
    publication.url,
  );
  const found = checkBuiltSite(files, { siteUrl: publication.url });

  const pageOf = new Map(publication.site.pages.map((page) => [page.slug, page]));
  const placed = (
    problem: { kind: SiteCheckKind; level: 'must' | 'should'; detail?: string },
    path: string,
  ): SiteCheckProblem => {
    const address = addressOf(path);
    const slug = address.replace(/^\/|\/$/g, '');
    const page = path.endsWith('index.html') ? pageOf.get(slug) : undefined;
    const blockId = page && problem.detail ? blockHolding(page, problem.detail) : undefined;
    return {
      ...problem,
      address,
      ...(page && { pageId: page.id, pageTitle: page.title }),
      ...(blockId && { blockId }),
    };
  };

  const problems = found.problems.map(({ kind, level, path, detail }) =>
    placed({ kind, level, ...(detail !== undefined && { detail }) }, path),
  );
  const tried = found.external.slice(0, MAX_EXTERNAL);
  const answers = await tryAll(tried, ({ url }) => links.status(url));
  tried.forEach(({ url, path }, index) => {
    const answer = answers[index];
    if (answer === 'broken') {
      problems.push(placed({ kind: 'brokenExternal', level: 'must', detail: url }, path));
    } else if (answer === 'unchecked') {
      problems.push(placed({ kind: 'uncheckedExternal', level: 'should', detail: url }, path));
    }
  });
  // What visitors would trip on first.
  problems.sort((a, b) => (a.level === b.level ? 0 : a.level === 'must' ? -1 : 1));

  const report: SiteCheckReport = {
    checkedAt: new Date().toISOString(),
    url: publication.url,
    pages: found.pages,
    bytes: found.bytes,
    problems,
    externalChecked: tried.length,
    externalSkipped: found.external.length - tried.length,
  };
  await db.update(publications).set({ check: report }).where(eq(publications.id, publication.id));
  return report;
}

/** The last check of the site that is online, or null when it has not been checked. */
export async function getSiteCheck(
  db: Database,
  userId: string,
  projectId: string,
): Promise<SiteCheckReport | null> {
  await requireRole(db, userId, projectId, 'viewer');
  const [row] = await db
    .select({ check: publications.check })
    .from(projects)
    .innerJoin(publications, eq(publications.id, projects.publicationId))
    .where(eq(projects.id, projectId));
  return row?.check ?? null;
}
