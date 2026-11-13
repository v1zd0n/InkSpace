import { and, eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { media, projects } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from './members.js';

export interface SiteIconView {
  /** The file name of one of the project's pictures (`/media/<icon>`); null: the made icon. */
  icon: string | null;
}

/** The project's own icon, as it is saved now. */
export async function iconOf(db: Database, projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ icon: projects.icon })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!row) throw notFound('Project');
  return row.icon;
}

export async function getSiteIcon(
  db: Database,
  userId: string,
  projectId: string,
): Promise<SiteIconView> {
  await requireRole(db, userId, projectId, 'viewer');
  return { icon: await iconOf(db, projectId) };
}

/**
 * Sets the picture the published site shows as its icon (from the next publish on); only a
 * picture of the same project will do. Null goes back to the icon made from the site's name.
 */
export async function saveSiteIcon(
  db: Database,
  userId: string,
  projectId: string,
  { icon }: SiteIconView,
): Promise<SiteIconView> {
  await requireRole(db, userId, projectId, 'editor');
  if (icon !== null) {
    const [own] = await db
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.projectId, projectId), eq(media.fileName, icon)));
    if (!own) {
      throw new HttpError(400, 'validation_failed', 'Not a picture of this project', {
        fields: { icon: 'invalid' },
      });
    }
  }
  await db.update(projects).set({ icon }).where(eq(projects.id, projectId));
  return { icon };
}
