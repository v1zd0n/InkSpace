import { and, count, desc, eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { pages, projectMembers, projects } from '../db/schema.js';
import { notFound } from '../errors.js';
import type { FileStorage } from '../media/storage.js';
import { copyProject } from '../workspace/duplicate.js';

export interface TemplateView {
  id: string;
  name: string;
  pageCount: number;
  createdAt: string;
}

/** The user's own templates, the newest first. */
export async function listTemplates(db: Database, userId: string): Promise<TemplateView[]> {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      createdAt: projects.createdAt,
      pageCount: count(pages.id),
    })
    .from(projects)
    .innerJoin(
      projectMembers,
      and(
        eq(projectMembers.projectId, projects.id),
        eq(projectMembers.userId, userId),
        eq(projectMembers.role, 'owner'),
      ),
    )
    .leftJoin(pages, eq(pages.projectId, projects.id))
    .where(eq(projects.isTemplate, true))
    .groupBy(projects.id)
    .orderBy(desc(projects.createdAt), desc(projects.id));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    pageCount: row.pageCount,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** One of the user's own templates; 404 for anything else (a site, someone else's template). */
export async function ownTemplate(
  db: Database,
  userId: string,
  templateId: string,
): Promise<TemplateView> {
  const found = (await listTemplates(db, userId)).find((template) => template.id === templateId);
  if (!found) throw notFound('Template');
  return found;
}

/**
 * "Запази като шаблон": a frozen copy of the site (pages, pictures, theme, modules; posts as
 * drafts) under a name, kept apart from the sites. Later changes to the site do not change it.
 */
export async function saveTemplate(
  db: Database,
  storage: FileStorage,
  userId: string,
  projectId: string,
  name: string,
): Promise<TemplateView> {
  const id = await copyProject(db, storage, userId, projectId, name, { isTemplate: true });
  return ownTemplate(db, userId, id);
}

/** A new site from one of the user's templates; answers the new project's id. */
export async function siteFromTemplate(
  db: Database,
  storage: FileStorage,
  userId: string,
  templateId: string,
  name: string,
): Promise<string> {
  await ownTemplate(db, userId, templateId);
  return copyProject(db, storage, userId, templateId, name);
}
