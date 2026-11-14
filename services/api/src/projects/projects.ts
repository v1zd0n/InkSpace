import { randomUUID } from 'node:crypto';

import {
  applySiteOps,
  createPage,
  defaultTokens,
  type DesignTokens,
  type Page,
  type SiteOperation,
  siteOperationSchema,
} from '@ssb/schema';
import { type ProjectPreview, projectPreview } from '@ssb/pages';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

import type { Database, Executor } from '../db/client.js';
import { pages, pageVersions, projectMembers, projects, type Role } from '../db/schema.js';
import { invalidOperations, notFound, versionConflict } from '../errors.js';
import { addProjectMember, requireRole } from './members.js';

/** A project as the API returns it. */
export interface ProjectView {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  homePageId: string;
  url: string | null;
  /** The current user's own marks: "Любим" and "Архив". */
  favourite: boolean;
  archived: boolean;
  pageCount: number;
  /** For the little picture of the site on its card. */
  preview: ProjectPreview;
}

const projectColumns = {
  id: projects.id,
  name: projects.name,
  role: projectMembers.role,
  createdAt: projects.createdAt,
  updatedAt: projects.updatedAt,
  publishedAt: projects.publishedAt,
  homePageId: projects.homePageId,
  url: projects.url,
  favourite: projectMembers.favourite,
  archivedAt: projectMembers.archivedAt,
  tokens: projects.tokens,
  home: pages.document,
  pageCount: sql<number>`(select count(*)::int from ${pages} where ${pages.projectId} = ${projects.id})`,
};

type ProjectRow = Awaited<ReturnType<typeof memberProjects>>[number];

function toView({ archivedAt, tokens, home, pageCount, ...row }: ProjectRow): ProjectView {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    archived: archivedAt !== null,
    pageCount: Number(pageCount),
    preview: projectPreview(tokens, home),
  };
}

function memberProjects(db: Executor, userId: string) {
  return db
    .select(projectColumns)
    .from(projects)
    .innerJoin(
      projectMembers,
      and(eq(projectMembers.projectId, projects.id), eq(projectMembers.userId, userId)),
    )
    .leftJoin(pages, and(eq(pages.projectId, projects.id), eq(pages.id, projects.homePageId)));
}

/** Every project the user is a member of, the last changed first. */
export async function listProjects(db: Database, userId: string): Promise<ProjectView[]> {
  // Templates are copies kept apart from the sites ("Моите шаблони").
  const rows = await memberProjects(db, userId)
    .where(eq(projects.isTemplate, false))
    .orderBy(desc(projects.updatedAt), desc(projects.createdAt));
  return rows.map(toView);
}

/** One project of the user; 404 if they are not a member. */
export async function getProject(
  db: Database,
  userId: string,
  projectId: string,
): Promise<ProjectView> {
  await requireRole(db, userId, projectId, 'viewer');
  const [row] = await memberProjects(db, userId).where(eq(projects.id, projectId));
  if (!row) throw notFound('Project');
  return toView(row);
}

export interface NewProject {
  name: string;
  /** The first page; by default an empty home page. */
  page?: Page;
  tokens?: DesignTokens;
  id?: string;
}

/**
 * Creates a project with its first page (version 0) and makes the user its owner, all in one
 * transaction.
 */
export async function createProject(
  db: Database,
  userId: string,
  { name, page, tokens = defaultTokens, id = randomUUID() }: NewProject,
): Promise<ProjectView> {
  const home = page ?? createPage({ id: randomUUID(), title: 'Начало' });
  await db.transaction(async (tx) => {
    await tx.insert(projects).values({
      id,
      name,
      settings: { name, language: 'bg' },
      tokens,
      homePageId: home.id,
    });
    await addProjectMember(tx, id, userId, 'owner');
    await tx.insert(pages).values({ projectId: id, id: home.id, document: home });
    await tx.insert(pageVersions).values({
      projectId: id,
      pageId: home.id,
      version: 0,
      kind: 'create',
      operations: [],
      inverses: [],
      authorId: userId,
    });
  });
  return getProject(db, userId, id);
}

export interface SiteView {
  version: number;
  settings: { name: string; language: string };
  tokens: DesignTokens;
  pages: { id: string; slug: string; title: string }[];
}

/** Settings, design tokens and the page list of a project. */
export async function getSite(db: Database, userId: string, projectId: string): Promise<SiteView> {
  await requireRole(db, userId, projectId, 'viewer');
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const pageRows = await db
    .select({ document: pages.document })
    .from(pages)
    .where(eq(pages.projectId, projectId))
    .orderBy(asc(pages.position), asc(pages.id));
  return {
    version: project.siteVersion,
    settings: project.settings,
    tokens: project.tokens,
    pages: pageRows.map(({ document }) => ({
      id: document.id,
      slug: document.slug,
      title: document.title,
    })),
  };
}

/** Checks raw site operations with @ssb/schema; invalid ones are answered with 400. */
function parseSiteOperations(raw: readonly unknown[]): SiteOperation[] {
  return raw.map((operation, index) => {
    const parsed = siteOperationSchema.safeParse(operation);
    if (!parsed.success) {
      throw invalidOperations(`Operation ${index} is not a valid site operation`);
    }
    return parsed.data;
  });
}

/** Applies site operations (design tokens) all or nothing and returns the new site version. */
export async function saveSiteOperations(
  db: Database,
  userId: string,
  projectId: string,
  baseVersion: number,
  rawOperations: readonly unknown[],
): Promise<number> {
  await requireRole(db, userId, projectId, 'editor');
  const operations = parseSiteOperations(rawOperations);

  return db.transaction(async (tx) => {
    const [project] = await tx
      .select({ tokens: projects.tokens, siteVersion: projects.siteVersion })
      .from(projects)
      .where(eq(projects.id, projectId))
      .for('update');
    if (!project) throw notFound('Project');
    if (project.siteVersion !== baseVersion) throw versionConflict('site', project.siteVersion);

    let tokens: DesignTokens;
    try {
      tokens = applySiteOps(project.tokens, operations).tokens;
    } catch (error) {
      throw invalidOperations(error instanceof Error ? error.message : 'Invalid site operation');
    }

    const nextVersion = project.siteVersion + 1;
    await tx
      .update(projects)
      .set({ tokens, siteVersion: nextVersion, updatedAt: sql`now()` })
      .where(eq(projects.id, projectId));
    return nextVersion;
  });
}
