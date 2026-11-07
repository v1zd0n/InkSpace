import {
  depthOf,
  excerptOf,
  maxDepth,
  type PostBody,
  postBodySchema,
  type PostStatus,
  type PublishedPost,
  slugify,
} from '@ssb/content';
import { and, desc, eq, isNotNull, lte, ne, or, sql } from 'drizzle-orm';

import type { Database, Executor } from '../db/client.js';
import { posts } from '../db/schema.js';
import { HttpError, notFound, versionConflict } from '../errors.js';
import { requireRole } from '../projects/members.js';

type PostRow = typeof posts.$inferSelect;

export interface PostSummaryView {
  id: string;
  title: string;
  slug: string;
  status: PostStatus;
  categories: string[];
  publishAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface PostView extends PostSummaryView {
  body: PostBody;
  excerpt: string;
  version: number;
  createdAt: string;
}

/** What people write for a post (`PostInput` of the contract). */
export interface PostFields {
  title: string;
  slug?: string;
  body: unknown;
  excerpt?: string;
  categories: string[];
}

/**
 * A scheduled post whose time has come counts as published, even before the scheduler has
 * marked it (see `publishDuePosts`), so everyone sees the same thing at the same time.
 */
function settled(row: PostRow, now: Date): PostRow {
  if (row.status !== 'scheduled' || !row.publishAt || row.publishAt > now) return row;
  return { ...row, status: 'published', publishedAt: row.publishAt, publishAt: null };
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

function summaryOf(row: PostRow): PostSummaryView {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.status,
    categories: row.categories,
    publishAt: iso(row.publishAt),
    publishedAt: iso(row.publishedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function postViewOf(row: PostRow, now = new Date()): PostView {
  const post = settled(row, now);
  return {
    ...summaryOf(post),
    body: post.body,
    excerpt: post.excerpt,
    version: post.version,
    createdAt: post.createdAt.toISOString(),
  };
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The text of a post, checked with `postBodySchema` and the deepest nesting allowed. */
function checkedBody(body: unknown): PostBody {
  const parsed = postBodySchema.safeParse(body);
  if (!parsed.success || depthOf(parsed.data) > maxDepth) {
    throw new HttpError(400, 'validation_failed', 'The text is not a document the blog can show', {
      fields: { body: 'invalid' },
    });
  }
  return parsed.data;
}

/** The post's fields as they are kept: trimmed, categories once each, the excerpt made if empty. */
function cleanFields(fields: PostFields) {
  const title = fields.title.trim();
  if (!title) {
    throw new HttpError(400, 'validation_failed', 'The post needs a title', {
      fields: { title: 'required' },
    });
  }
  const body = checkedBody(fields.body);
  return {
    title,
    body,
    excerpt: fields.excerpt?.trim() || excerptOf(body),
    categories: [...new Set(fields.categories.map((category) => category.trim()))].filter(Boolean),
  };
}

/** The first free address: `wanted`, then `wanted-2`, `wanted-3`, … (another post of the project has it). */
async function freeSlug(
  db: Executor,
  projectId: string,
  wanted: string,
  postId: string | null,
): Promise<string> {
  const taken = new Set(
    (
      await db
        .select({ slug: posts.slug })
        .from(posts)
        .where(
          and(
            eq(posts.projectId, projectId),
            or(eq(posts.slug, wanted), sql`${posts.slug} LIKE ${`${wanted}-%`}`),
            postId ? ne(posts.id, postId) : undefined,
          ),
        )
    ).map((row) => row.slug),
  );
  let slug = wanted;
  for (let n = 2; taken.has(slug); n += 1) slug = `${wanted}-${n}`;
  return slug;
}

/** True when Postgres refused a row because a unique value is taken. */
function isUniqueViolation(error: unknown): boolean {
  const codeOf = (value: unknown) =>
    typeof value === 'object' && value !== null && 'code' in value ? value.code : undefined;
  const cause = error instanceof Error ? error.cause : undefined;
  return codeOf(error) === '23505' || codeOf(cause) === '23505';
}

/** Runs a write that picks a free address, again if another save took that address meanwhile. */
async function withFreeSlug<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await write();
    } catch (error) {
      if (attempt >= 3 || !isUniqueViolation(error)) throw error;
    }
  }
}

async function findPost(db: Database, projectId: string, postId: string): Promise<PostRow> {
  if (!uuidPattern.test(postId)) throw notFound('Post');
  const [row] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, postId), eq(posts.projectId, projectId)));
  if (!row) throw notFound('Post');
  return row;
}

/** The project's posts, the most recently changed first. Viewers may read them. */
export async function listPosts(
  db: Database,
  userId: string,
  projectId: string,
): Promise<PostSummaryView[]> {
  await requireRole(db, userId, projectId, 'viewer');
  const now = new Date();
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.projectId, projectId))
    .orderBy(desc(posts.updatedAt), desc(posts.id));
  return rows.map((row) => summaryOf(settled(row, now)));
}

export async function getPost(
  db: Database,
  userId: string,
  projectId: string,
  postId: string,
): Promise<PostView> {
  await requireRole(db, userId, projectId, 'viewer');
  return postViewOf(await findPost(db, projectId, postId));
}

/** A new post, as a draft; its address is made from the title when none is given. */
export async function createPost(
  db: Database,
  userId: string,
  projectId: string,
  fields: PostFields,
): Promise<PostView> {
  await requireRole(db, userId, projectId, 'editor');
  const clean = cleanFields(fields);
  const wanted = fields.slug || slugify(clean.title);
  const row = await withFreeSlug(async () => {
    const slug = await freeSlug(db, projectId, wanted, null);
    const [inserted] = await db
      .insert(posts)
      .values({ projectId, ...clean, slug, authorId: userId })
      .returning();
    return inserted;
  });
  if (!row) throw new Error('The post was not saved');
  return postViewOf(row);
}

/**
 * Saves a post made on `baseVersion`; if it changed since, the answer is 409. A published post
 * stays published: its new text goes online with the next publish of the site.
 */
export async function savePost(
  db: Database,
  userId: string,
  projectId: string,
  postId: string,
  fields: PostFields,
  baseVersion: number,
): Promise<PostView> {
  await requireRole(db, userId, projectId, 'editor');
  const clean = cleanFields(fields);
  const row = await withFreeSlug(() =>
    db.transaction(async (tx) => {
      if (!uuidPattern.test(postId)) throw notFound('Post');
      const [current] = await tx
        .select()
        .from(posts)
        .where(and(eq(posts.id, postId), eq(posts.projectId, projectId)))
        .for('update');
      if (!current) throw notFound('Post');
      if (current.version !== baseVersion) throw versionConflict('post', current.version);
      const wanted = fields.slug || slugify(clean.title);
      const slug = wanted === current.slug ? wanted : await freeSlug(tx, projectId, wanted, postId);
      const [saved] = await tx
        .update(posts)
        .set({ ...clean, slug, version: current.version + 1, updatedAt: new Date() })
        .where(eq(posts.id, postId))
        .returning();
      return saved;
    }),
  );
  if (!row) throw notFound('Post');
  return postViewOf(row);
}

export async function deletePost(
  db: Database,
  userId: string,
  projectId: string,
  postId: string,
): Promise<void> {
  await requireRole(db, userId, projectId, 'editor');
  await findPost(db, projectId, postId);
  await db.delete(posts).where(eq(posts.id, postId));
}

/**
 * Publishes a post now (no `at`, or a time that has passed) or schedules it for `at`. A post
 * that was online before keeps the time it first went online.
 */
export async function publishPost(
  db: Database,
  userId: string,
  projectId: string,
  postId: string,
  at: string | null | undefined,
): Promise<PostView> {
  await requireRole(db, userId, projectId, 'editor');
  const current = settled(await findPost(db, projectId, postId), new Date());
  const now = new Date();
  const when = at ? new Date(at) : null;
  const change =
    when && when > now
      ? { status: 'scheduled' as const, publishAt: when, publishedAt: null }
      : { status: 'published' as const, publishAt: null, publishedAt: current.publishedAt ?? now };
  const [row] = await db
    .update(posts)
    .set({ ...change, version: sql`${posts.version} + 1`, updatedAt: now })
    .where(eq(posts.id, postId))
    .returning();
  if (!row) throw notFound('Post');
  return postViewOf(row, now);
}

/** Takes a post back to a draft; a scheduled one is not published then. */
export async function unpublishPost(
  db: Database,
  userId: string,
  projectId: string,
  postId: string,
): Promise<PostView> {
  await requireRole(db, userId, projectId, 'editor');
  await findPost(db, projectId, postId);
  const [row] = await db
    .update(posts)
    .set({
      status: 'draft',
      publishAt: null,
      publishedAt: null,
      version: sql`${posts.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(posts.id, postId))
    .returning();
  if (!row) throw notFound('Post');
  return postViewOf(row);
}

/** The posts that are online (published, or scheduled for a time that has passed), for a build. */
export async function onlinePosts(
  db: Database,
  projectId: string,
  now = new Date(),
): Promise<PublishedPost[]> {
  const rows = await db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.projectId, projectId),
        or(
          eq(posts.status, 'published'),
          and(eq(posts.status, 'scheduled'), isNotNull(posts.publishAt), lte(posts.publishAt, now)),
        ),
      ),
    );
  return rows.map((row) => {
    const post = settled(row, now);
    return {
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      categories: post.categories,
      publishedAt: (post.publishedAt ?? post.updatedAt).toISOString(),
      body: post.body,
    };
  });
}

/**
 * Marks the scheduled posts whose time has come as published and answers the projects they
 * belong to, whose sites then need building again (the scheduler does it every minute).
 */
export async function publishDuePosts(db: Database, now = new Date()): Promise<string[]> {
  const rows = await db
    .update(posts)
    .set({ status: 'published', publishedAt: sql`${posts.publishAt}`, publishAt: null })
    .where(and(eq(posts.status, 'scheduled'), lte(posts.publishAt, now)))
    .returning({ projectId: posts.projectId });
  return [...new Set(rows.map((row) => row.projectId))];
}
