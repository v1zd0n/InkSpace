import { sql } from 'drizzle-orm';

import type { Database } from './client.js';

/** Empties every table. Tests only: it deletes all data. */
export async function resetDatabase(db: Database): Promise<void> {
  await db.execute(
    sql`TRUNCATE users, sessions, projects, project_members, pages, page_versions, media, publications, posts, invitations, module_records, api_keys, webhooks, custom_domains, site_modules, feedback, shop_events, github_repositories CASCADE`,
  );
}
