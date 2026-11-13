import { zipAdapter } from '@ssb/deploy';
import { eq } from 'drizzle-orm';

import { projects } from '../db/schema.js';
import { notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { buildProjectSite, loadSite, type PublishDeps } from './publish.js';
import { siteNameOf } from './siteName.js';

export interface SiteDownload {
  fileName: string;
  bytes: Uint8Array;
}

/**
 * "Свали сайта": the site as it is now, built exactly as it would go online (pages, fonts,
 * pictures, icon, sitemap), in one ZIP to host anywhere. Nothing goes online and no
 * publication is kept. Editors and owners.
 */
export async function exportProject(
  deps: Omit<PublishDeps, 'publisher'>,
  userId: string,
  projectId: string,
): Promise<SiteDownload> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const [project] = await db
    .select({ name: projects.name, siteName: projects.siteName, url: projects.url })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const site = await loadSite(db, projectId);
  const files = await buildProjectSite(deps, projectId, site, project.url ?? undefined);
  const name = project.siteName ?? siteNameOf(project.name);
  const result = await zipAdapter().deploy({ site: name, files });
  if (!result.download) throw new Error('The ZIP was not made');
  return result.download;
}
