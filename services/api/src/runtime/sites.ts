import type { ModuleStore, RuntimeSite, SiteDirectory, StoredRecord } from '@ssb/runtime';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { enabledModules } from '../modules/modules.js';
import { customDomains, moduleRecords, projectMembers, projects, users } from '../db/schema.js';

/**
 * The runtime's view of the published sites, read from the API's database: a site is a
 * published project with a site key. The runtime (services/runtime) answers visitors with it.
 */

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a contact form's messages go until an address is set (`form_recipient`): the owner's account. */
function ownerAddress(email: string | null): string | null {
  return email && !email.endsWith('@users.invalid') ? email : null;
}

export function databaseSiteDirectory(db: Database): SiteDirectory {
  const find = async (where: SQL): Promise<RuntimeSite | null> => {
    const [row] = await db
      .select({
        id: projects.id,
        key: projects.siteKey,
        url: projects.url,
        settings: projects.settings,
        formRecipient: projects.formRecipient,
        ownerEmail: users.email,
        domain: customDomains.name,
      })
      .from(projects)
      .leftJoin(
        customDomains,
        and(eq(customDomains.projectId, projects.id), eq(customDomains.status, 'active')),
      )
      .leftJoin(
        projectMembers,
        and(eq(projectMembers.projectId, projects.id), eq(projectMembers.role, 'owner')),
      )
      .leftJoin(users, eq(users.id, projectMembers.userId))
      .where(where)
      .orderBy(projectMembers.createdAt)
      .limit(1);
    if (!row?.key || !row.url) return null;
    const language = row.settings.language === 'en' ? 'en' : 'bg';
    const enabled = await enabledModules(db, row.id);
    return {
      siteId: row.id,
      key: row.key,
      // Forms are sent from the subdomain, and from the own domain once it is active.
      origins: [
        new URL(row.url).origin,
        ...(row.domain ? [`https://${row.domain}`, `https://www.${row.domain}`] : []),
      ],
      turnstile: false,
      language,
      modules: {
        'contact-form': {
          enabled: enabled.has('contact-form'),
          settings: { recipient: row.formRecipient ?? ownerAddress(row.ownerEmail), language },
        },
        // Visitor stats (B13) are always on: they keep no personal data.
        visits: { enabled: enabled.has('visits'), settings: {} },
      },
    };
  };
  return {
    findByKey: (key) => find(eq(projects.siteKey, key)),
    findById: async (siteId) => (uuidPattern.test(siteId) ? find(eq(projects.id, siteId)) : null),
  };
}

const toRecord = (row: typeof moduleRecords.$inferSelect): StoredRecord => ({
  id: row.id,
  createdAt: row.createdAt,
  data: row.data,
});

/** Called after a record is kept, e.g. to tell webhooks about a contact form message. */
export type RecordKept = (
  siteId: string,
  moduleId: string,
  collection: string,
  record: StoredRecord,
) => void;

/** The modules' data in PostgreSQL; each store sees only one site's and one module's rows. */
export function databaseModuleStore(db: Database, onKept?: RecordKept): ModuleStore {
  return {
    forModule(siteId, moduleId) {
      const scope = (collection: string) =>
        and(
          eq(moduleRecords.projectId, siteId),
          eq(moduleRecords.moduleId, moduleId),
          eq(moduleRecords.collection, collection),
        );
      return {
        async insert(collection, data) {
          const [row] = await db
            .insert(moduleRecords)
            .values({ projectId: siteId, moduleId, collection, data })
            .returning();
          if (!row) throw new Error('The record was not saved');
          const record = toRecord(row);
          onKept?.(siteId, moduleId, collection, record);
          return record;
        },
        async list(collection, { limit = 100 } = {}) {
          const rows = await db
            .select()
            .from(moduleRecords)
            .where(scope(collection))
            .orderBy(desc(moduleRecords.createdAt), desc(moduleRecords.id))
            .limit(limit);
          return rows.map(toRecord);
        },
        async count(collection) {
          const [row] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(moduleRecords)
            .where(scope(collection));
          return row?.count ?? 0;
        },
      };
    },
  };
}
