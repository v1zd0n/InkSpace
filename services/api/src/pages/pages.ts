import { registry } from '@ssb/blocks';
import {
  applyOps,
  type Operation,
  OperationError,
  operationSchema,
  type Page,
  type Seo,
  validate,
} from '@ssb/schema';
import { isDeepStrictEqual } from 'node:util';
import { and, desc, eq, gt, sql } from 'drizzle-orm';

import type { Database, Transaction } from '../db/client.js';
import {
  pages,
  pageVersions,
  projects,
  type SeoChange,
  users,
  type VersionKind,
} from '../db/schema.js';
import { HttpError, invalidOperations, notFound, versionConflict } from '../errors.js';
import { requireRole } from '../projects/members.js';

export interface PageAddress {
  projectId: string;
  pageId: string;
}

export interface PageDocument {
  page: Page;
  version: number;
}

const pageWhere = ({ projectId, pageId }: PageAddress) =>
  and(eq(pages.projectId, projectId), eq(pages.id, pageId));

/** A page with its current version. Viewers may read it. */
export async function getPage(
  db: Database,
  userId: string,
  address: PageAddress,
): Promise<PageDocument> {
  await requireRole(db, userId, address.projectId, 'viewer');
  const [row] = await db
    .select({ page: pages.document, version: pages.version })
    .from(pages)
    .where(pageWhere(address));
  if (!row) throw notFound('Page');
  return row;
}

/** Checks raw operations with the Zod schema of @ssb/schema. */
export function parseOperations(raw: readonly unknown[]): Operation[] {
  return raw.map((operation, index) => {
    const parsed = operationSchema.safeParse(operation);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? ` at ${issue.path.join('.')}` : '';
      throw invalidOperations(`Operation ${index} is not valid${where}: ${issue?.message ?? ''}`);
    }
    return parsed.data;
  });
}

/**
 * Applies operations to a page and checks the result with the block registry. Throws
 * `invalid_operations` if one operation does not fit or the page would break the block rules;
 * the page itself is never changed.
 */
export function applyAndValidate(
  page: Page,
  operations: readonly Operation[],
): { page: Page; inverses: Operation[] } {
  let result: { page: Page; inverses: Operation[] };
  try {
    result = applyOps(page, operations);
  } catch (error) {
    if (error instanceof OperationError) throw invalidOperations(error.message);
    throw error;
  }
  const checked = validate(result.page, registry);
  if (!checked.ok) {
    throw invalidOperations(checked.issues[0]?.message ?? 'The page would not be valid');
  }
  return result;
}

/** Locks the page row until the transaction ends, so two saves never interleave. */
async function lockPage(tx: Transaction, address: PageAddress) {
  const [row] = await tx
    .select({ document: pages.document, version: pages.version })
    .from(pages)
    .where(pageWhere(address))
    .for('update');
  if (!row) throw notFound('Page');
  return row;
}

interface Commit {
  address: PageAddress;
  userId: string;
  version: number;
  kind: VersionKind;
  page: Page;
  operations: Operation[];
  inverses: Operation[];
  restoredFrom?: number;
  seo?: SeoChange;
}

/** Stores the new page, its version row, and marks the project as changed. */
async function commit(tx: Transaction, change: Commit): Promise<void> {
  const { address } = change;
  await tx.insert(pageVersions).values({
    projectId: address.projectId,
    pageId: address.pageId,
    version: change.version,
    kind: change.kind,
    operations: change.operations,
    inverses: change.inverses,
    restoredFrom: change.restoredFrom ?? null,
    seo: change.seo ?? null,
    authorId: change.userId,
  });
  await tx
    .update(pages)
    .set({ document: change.page, version: change.version, updatedAt: sql`now()` })
    .where(pageWhere(address));
  await tx
    .update(projects)
    .set({ updatedAt: sql`now()` })
    .where(eq(projects.id, address.projectId));
}

/**
 * Saves a batch of operations, all or nothing. The batch must be made on the current version
 * (`baseVersion`), otherwise someone else saved in between and the answer is 409.
 */
export async function savePageOperations(
  db: Database,
  userId: string,
  address: PageAddress,
  baseVersion: number,
  rawOperations: readonly unknown[],
): Promise<number> {
  await requireRole(db, userId, address.projectId, 'editor');
  const operations = parseOperations(rawOperations);

  return db.transaction(async (tx) => {
    const current = await lockPage(tx, address);
    if (current.version !== baseVersion) throw versionConflict('page', current.version);

    const { page, inverses } = applyAndValidate(current.document, operations);
    const version = current.version + 1;
    await commit(tx, { address, userId, version, kind: 'edit', page, operations, inverses });
    return version;
  });
}

/**
 * Saves a page's search and sharing texts as a new version. There is no operation for them, so
 * the version row keeps the texts before and after, and restoring reads them from there.
 */
export async function savePageSeo(
  db: Database,
  userId: string,
  address: PageAddress,
  baseVersion: number,
  seo: Seo,
): Promise<number> {
  await requireRole(db, userId, address.projectId, 'editor');

  return db.transaction(async (tx) => {
    const current = await lockPage(tx, address);
    if (current.version !== baseVersion) throw versionConflict('page', current.version);

    const page = { ...current.document, seo };
    const version = current.version + 1;
    await commit(tx, {
      address,
      userId,
      version,
      kind: 'edit',
      page,
      operations: [],
      inverses: [],
      seo: { before: current.document.seo, after: seo },
    });
    return version;
  });
}

export interface PageVersionView {
  version: number;
  kind: VersionKind;
  operationCount: number;
  restoredFrom: number | null;
  createdAt: string;
  author: { id: string; name: string } | null;
}

/** Every saved version of a page, the newest first. */
export async function listPageVersions(
  db: Database,
  userId: string,
  address: PageAddress,
): Promise<PageVersionView[]> {
  await getPage(db, userId, address);
  const rows = await db
    .select({
      version: pageVersions.version,
      kind: pageVersions.kind,
      operationCount: sql<number>`jsonb_array_length(${pageVersions.operations})`.mapWith(Number),
      restoredFrom: pageVersions.restoredFrom,
      createdAt: pageVersions.createdAt,
      authorId: users.id,
      authorName: users.name,
    })
    .from(pageVersions)
    .leftJoin(users, eq(users.id, pageVersions.authorId))
    .where(
      and(eq(pageVersions.projectId, address.projectId), eq(pageVersions.pageId, address.pageId)),
    )
    .orderBy(desc(pageVersions.version));

  return rows.map(({ authorId, authorName, createdAt, ...row }) => ({
    ...row,
    createdAt: createdAt.toISOString(),
    author: authorId && authorName !== null ? { id: authorId, name: authorName } : null,
  }));
}

/**
 * Brings back the page of an older version. The inverses of every later version are applied,
 * newest first, which gives exactly the old page; the result is saved as a new version, so the
 * history stays complete and restoring can itself be undone.
 */
export async function restorePageVersion(
  db: Database,
  userId: string,
  address: PageAddress,
  target: number,
  baseVersion: number,
): Promise<PageDocument> {
  await requireRole(db, userId, address.projectId, 'editor');

  return db.transaction(async (tx) => {
    const current = await lockPage(tx, address);
    if (current.version !== baseVersion) throw versionConflict('page', current.version);
    if (target > current.version) throw notFound('Version');
    if (target === current.version) {
      throw new HttpError(400, 'already_current', 'The page already has this version');
    }

    const later = await tx
      .select({ inverses: pageVersions.inverses, seo: pageVersions.seo })
      .from(pageVersions)
      .where(
        and(
          eq(pageVersions.projectId, address.projectId),
          eq(pageVersions.pageId, address.pageId),
          gt(pageVersions.version, target),
        ),
      )
      .orderBy(desc(pageVersions.version));

    const operations = later.flatMap((row) => row.inverses);
    const restored = applyAndValidate(current.document, operations);
    // The texts before the first later change of them are the texts of the target version.
    const firstSeoChange = later.findLast((row) => row.seo)?.seo;
    const page = firstSeoChange ? { ...restored.page, seo: firstSeoChange.before } : restored.page;
    const seoChanged = !isDeepStrictEqual(page.seo, current.document.seo);
    const version = current.version + 1;
    await commit(tx, {
      address,
      userId,
      version,
      kind: 'restore',
      page,
      operations,
      inverses: restored.inverses,
      restoredFrom: target,
      ...(seoChanged && { seo: { before: current.document.seo, after: page.seo } }),
    });
    return { page, version };
  });
}
