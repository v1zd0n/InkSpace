import { randomUUID } from 'node:crypto';

import {
  copyOfPage,
  maxTitleLength,
  menuOperations,
  movedPages,
  newPage,
  type PageEntry,
  pageSlug,
  retitledPage,
} from '@ssb/pages';
import type { Page } from '@ssb/schema';
import { and, asc, eq, sql } from 'drizzle-orm';

import type { Database, Transaction } from '../db/client.js';
import { pages, pageVersions, projects } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { applyAndValidate, type PageDocument } from './pages.js';

/** The most pages a site may have. */
export const maxPages = 30;

interface Row {
  id: string;
  position: number;
  document: Page;
  version: number;
}

/** The site's pages in their order, locked until the transaction ends. */
async function lockPages(tx: Transaction, projectId: string): Promise<Row[]> {
  return tx
    .select({
      id: pages.id,
      position: pages.position,
      document: pages.document,
      version: pages.version,
    })
    .from(pages)
    .where(eq(pages.projectId, projectId))
    .orderBy(asc(pages.position), asc(pages.id))
    .for('update');
}

const entryOf = (page: Page): PageEntry => ({ id: page.id, slug: page.slug, title: page.title });

/**
 * Makes the menu of every page list the site's pages (one saved version a page that changes),
 * so the pages stay joined whenever one is added or taken away.
 */
async function syncMenus(
  tx: Transaction,
  projectId: string,
  userId: string,
  rows: readonly Row[],
  entries: readonly PageEntry[],
  brand: string,
): Promise<void> {
  for (const row of rows) {
    const operations = menuOperations(row.document, entries, brand);
    if (operations.length === 0) continue;
    const { page, inverses } = applyAndValidate(row.document, operations);
    const version = row.version + 1;
    await tx.insert(pageVersions).values({
      projectId,
      pageId: row.id,
      version,
      kind: 'edit',
      operations,
      inverses,
      authorId: userId,
    });
    await tx
      .update(pages)
      .set({ document: page, version, updatedAt: sql`now()` })
      .where(and(eq(pages.projectId, projectId), eq(pages.id, row.id)));
  }
}

async function projectOf(tx: Transaction, projectId: string) {
  const [project] = await tx
    .select({ homePageId: projects.homePageId, settings: projects.settings })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for('update');
  if (!project) throw notFound('Project');
  return project;
}

/**
 * Adds a page to the site, after the others: its address comes from its title, it takes the home
 * page's menu and footer, and every page's menu then lists it. Needs the role editor or owner.
 */
/** A title as it is kept: trimmed, not empty, not too long. */
function checkedTitle(raw: string): string {
  const title = raw.trim();
  if (!title || title.length > maxTitleLength) {
    throw new HttpError(400, 'validation_failed', 'A page needs a title', {
      fields: { title: title ? 'too_long' : 'required' },
    });
  }
  return title;
}

export async function createSitePage(
  db: Database,
  userId: string,
  projectId: string,
  rawTitle: string,
  copyOf?: string,
): Promise<PageDocument> {
  await requireRole(db, userId, projectId, 'editor');
  const title = checkedTitle(rawTitle);
  return db.transaction(async (tx) => {
    const project = await projectOf(tx, projectId);
    const rows = await lockPages(tx, projectId);
    if (rows.length >= maxPages) {
      throw new HttpError(400, 'too_many_pages', `A site has at most ${maxPages} pages`);
    }
    const home = rows.find((row) => row.id === project.homePageId)?.document ?? null;
    const slug = pageSlug(
      title,
      rows.map((row) => row.document.slug),
    );
    const id = randomUUID();
    let created: Page;
    if (copyOf) {
      const source = rows.find((row) => row.id === copyOf)?.document;
      if (!source) throw notFound('Page');
      created = copyOfPage(source, id, title, slug);
    } else {
      created = newPage({ id, title, slug, home });
    }
    const entries = [...rows.map((row) => entryOf(row.document)), entryOf(created)];
    // The new page starts with the menu of all the pages (its first version).
    const page = applyAndValidate(
      created,
      menuOperations(created, entries, project.settings.name),
    ).page;
    const position = Math.max(-1, ...rows.map((row) => row.position)) + 1;
    await tx.insert(pages).values({ projectId, id, position, document: page, version: 0 });
    await tx.insert(pageVersions).values({
      projectId,
      pageId: id,
      version: 0,
      kind: 'create',
      operations: [],
      inverses: [],
      authorId: userId,
    });
    await syncMenus(tx, projectId, userId, rows, entries, project.settings.name);
    await tx
      .update(projects)
      .set({ updatedAt: sql`now()` })
      .where(eq(projects.id, projectId));
    return { page, version: 0 };
  });
}

/**
 * Takes a page away with its versions, and its link out of every other page's menu. The home
 * page stays. Needs the role editor or owner.
 */
export async function deleteSitePage(
  db: Database,
  userId: string,
  projectId: string,
  pageId: string,
): Promise<void> {
  await requireRole(db, userId, projectId, 'editor');
  await db.transaction(async (tx) => {
    const project = await projectOf(tx, projectId);
    const rows = await lockPages(tx, projectId);
    if (!rows.some((row) => row.id === pageId)) throw notFound('Page');
    if (pageId === project.homePageId) {
      throw new HttpError(400, 'home_page', 'The home page cannot be deleted');
    }
    await tx.delete(pages).where(and(eq(pages.projectId, projectId), eq(pages.id, pageId)));
    const rest = rows.filter((row) => row.id !== pageId);
    const entries = rest.map((row) => entryOf(row.document));
    await syncMenus(tx, projectId, userId, rest, entries, project.settings.name);
    await tx
      .update(projects)
      .set({ updatedAt: sql`now()` })
      .where(eq(projects.id, projectId));
  });
}

export interface PageChange {
  /** A new title; the address follows it (the home page keeps `/`). */
  title?: string;
  /** A new place in the page list (0 is the first); the home page stays first. */
  position?: number;
}

/**
 * Renames a page or moves it in the order of the pages (and so of the menu); every page's menu
 * then follows. The site's page list as it is now. Needs the role editor or owner.
 */
export async function changeSitePage(
  db: Database,
  userId: string,
  projectId: string,
  pageId: string,
  change: PageChange,
): Promise<PageEntry[]> {
  await requireRole(db, userId, projectId, 'editor');
  const title = change.title === undefined ? undefined : checkedTitle(change.title);
  return db.transaction(async (tx) => {
    const project = await projectOf(tx, projectId);
    let rows = await lockPages(tx, projectId);
    const row = rows.find((candidate) => candidate.id === pageId);
    if (!row) throw notFound('Page');

    if (title !== undefined && title !== row.document.title) {
      const document = retitledPage(
        row.document,
        title,
        rows.map((other) => entryOf(other.document)),
      );
      const version = row.version + 1;
      // There is no operation for a page's title: the version keeps no operations (like SEO).
      await tx.insert(pageVersions).values({
        projectId,
        pageId,
        version,
        kind: 'edit',
        operations: [],
        inverses: [],
        authorId: userId,
      });
      await tx
        .update(pages)
        .set({ document, version, updatedAt: sql`now()` })
        .where(and(eq(pages.projectId, projectId), eq(pages.id, pageId)));
      rows = rows.map((candidate) =>
        candidate.id === pageId ? { ...candidate, document, version } : candidate,
      );
    }

    if (change.position !== undefined) {
      const ordered = movedPages(
        rows.map((candidate) => ({ ...entryOf(candidate.document), row: candidate })),
        pageId,
        change.position,
      );
      rows = ordered.map(({ row: candidate }, position) => ({ ...candidate, position }));
      for (const candidate of rows) {
        await tx
          .update(pages)
          .set({ position: candidate.position })
          .where(and(eq(pages.projectId, projectId), eq(pages.id, candidate.id)));
      }
    }

    const entries = rows.map((candidate) => entryOf(candidate.document));
    await syncMenus(tx, projectId, userId, rows, entries, project.settings.name);
    await tx
      .update(projects)
      .set({ updatedAt: sql`now()` })
      .where(eq(projects.id, projectId));
    return entries;
  });
}
