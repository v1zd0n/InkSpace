import type { FeatureModuleInfo, ModuleRegistry } from '@ssb/runtime';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { siteModules } from '../db/schema.js';
import { notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';

/**
 * Feature modules (Management tab → Modules): the runtime's modules a site can turn on or off.
 * A site without a choice of its own has the module's default; the contact form and visitor
 * stats are on by default, as they were before sites could choose.
 */

/** Modules that are on until a site turns them off. */
export const modulesOnByDefault: ReadonlySet<string> = new Set(['contact-form', 'visits']);

/** Which modules a site has on: its own choices over the defaults. */
export async function enabledModules(db: Database, projectId: string): Promise<Set<string>> {
  const rows = await db
    .select({ moduleId: siteModules.moduleId, enabled: siteModules.enabled })
    .from(siteModules)
    .where(eq(siteModules.projectId, projectId));
  const enabled = new Set(modulesOnByDefault);
  for (const row of rows) {
    if (row.enabled) enabled.add(row.moduleId);
    else enabled.delete(row.moduleId);
  }
  return enabled;
}

async function catalogOf(
  db: Database,
  registry: ModuleRegistry,
  projectId: string,
  language: 'bg' | 'en',
): Promise<FeatureModuleInfo[]> {
  const enabled = await enabledModules(db, projectId);
  const modules = Object.fromEntries(
    [...enabled].map((id) => [id, { enabled: true, settings: {} }]),
  );
  return registry.catalog(language, { siteId: projectId, modules });
}

/** The modules a site can use, and which are on (everybody on the team). */
export async function listModules(
  db: Database,
  registry: ModuleRegistry,
  userId: string,
  projectId: string,
  language: 'bg' | 'en',
) {
  await requireRole(db, userId, projectId, 'viewer');
  return { items: await catalogOf(db, registry, projectId, language) };
}

/** Turns a module on or off (owner only); 404 for a module the runtime does not have. */
export async function setModule(
  db: Database,
  registry: ModuleRegistry,
  userId: string,
  projectId: string,
  moduleId: string,
  enabled: boolean,
  language: 'bg' | 'en',
) {
  await requireRole(db, userId, projectId, 'owner');
  if (!registry.get(moduleId)) throw notFound('Module');
  await db
    .insert(siteModules)
    .values({ projectId, moduleId, enabled })
    .onConflictDoUpdate({
      target: [siteModules.projectId, siteModules.moduleId],
      set: { enabled, updatedAt: new Date() },
    });
  return { items: await catalogOf(db, registry, projectId, language) };
}

/** The language of the module names: English when the studio asks for it, else Bulgarian. */
export function catalogLanguage(acceptLanguage: string | undefined): 'bg' | 'en' {
  return acceptLanguage?.trim().toLowerCase().startsWith('en') ? 'en' : 'bg';
}
