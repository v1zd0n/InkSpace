import { and, eq, sql } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { projectMembers } from '../db/schema.js';
import { requireRole } from './members.js';
import { getProject, type ProjectView } from './projects.js';

/** The marks one member puts on a project in their own list. */
export interface ProjectMarks {
  favourite?: boolean;
  archived?: boolean;
}

/**
 * "Любим" and "Архивирай" in "Моите проекти": marks of the user alone, so every member of a
 * team keeps their own list in order. Archiving deletes nothing and takes nothing offline. Any
 * role may do it.
 */
export async function markProject(
  db: Database,
  userId: string,
  projectId: string,
  { favourite, archived }: ProjectMarks,
): Promise<ProjectView> {
  await requireRole(db, userId, projectId, 'viewer');
  const set = {
    ...(favourite !== undefined && { favourite }),
    ...(archived !== undefined && { archivedAt: archived ? sql`now()` : null }),
  };
  if (Object.keys(set).length > 0) {
    await db
      .update(projectMembers)
      .set(set)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));
  }
  return getProject(db, userId, projectId);
}
