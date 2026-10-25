import { and, eq } from 'drizzle-orm';

import type { Executor } from '../db/client.js';
import { projectMembers, type Role } from '../db/schema.js';
import { forbidden, notFound } from '../errors.js';

const rank: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

/** Whether a role allows what `minimum` allows (owner > editor > viewer). */
export function hasRole(role: Role, minimum: Role): boolean {
  return rank[role] >= rank[minimum];
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user's role in a project, or null if they are not a member (or the project is unknown). */
export async function findRole(
  db: Executor,
  userId: string,
  projectId: string,
): Promise<Role | null> {
  if (!uuidPattern.test(projectId)) return null;
  const [row] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));
  return row?.role ?? null;
}

/**
 * Checks that the user may do something in a project and returns their role. People who are
 * not members get 404, so they cannot even find out that the project exists; members whose
 * role is too low get 403.
 */
export async function requireRole(
  db: Executor,
  userId: string,
  projectId: string,
  minimum: Role,
): Promise<Role> {
  const role = await findRole(db, userId, projectId);
  if (!role) throw notFound('Project');
  if (!hasRole(role, minimum)) throw forbidden();
  return role;
}

/** Adds someone to a project, or changes their role if they are already a member. */
export async function addProjectMember(
  db: Executor,
  projectId: string,
  userId: string,
  role: Role,
): Promise<void> {
  await db
    .insert(projectMembers)
    .values({ projectId, userId, role })
    .onConflictDoUpdate({
      target: [projectMembers.projectId, projectMembers.userId],
      set: { role },
    });
}
