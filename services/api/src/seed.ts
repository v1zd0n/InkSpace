import { registry } from '@ssb/blocks';
import { validate } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { eq } from 'drizzle-orm';

import { hashPassword } from './auth/passwords.js';
import type { Database } from './db/client.js';
import { projects, type Role, users } from './db/schema.js';
import { addProjectMember } from './projects/members.js';
import { createProject } from './projects/projects.js';

/**
 * Test accounts, one for every role, all members of one demo project. The passwords are public
 * (services/api/README.md), so the seed never runs in production.
 */
export const seedAccounts = [
  { role: 'owner', name: 'Демо собственик', email: 'owner@primer.bg', password: 'owner-parola' },
  { role: 'editor', name: 'Демо редактор', email: 'editor@primer.bg', password: 'editor-parola' },
  { role: 'viewer', name: 'Демо читател', email: 'viewer@primer.bg', password: 'viewer-parola' },
] as const satisfies readonly { role: Role; name: string; email: string; password: string }[];

export const demoProjectId = '5e1d0000-0000-4000-8000-000000000001';

/** Creates (or refreshes) the test accounts and the demo project. Safe to run again. */
export async function seed(
  db: Database,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'The seed creates accounts with public passwords; it never runs in production.',
    );
  }

  const page = fixtures.smallBusiness;
  const checked = validate(page, registry);
  if (!checked.ok) throw new Error(`The demo page is not valid: ${checked.issues[0]?.message}`);

  const ids: Partial<Record<Role, string>> = {};
  for (const account of seedAccounts) {
    const passwordHash = await hashPassword(account.password);
    const [user] = await db
      .insert(users)
      .values({ name: account.name, email: account.email, passwordHash })
      .onConflictDoUpdate({ target: users.email, set: { name: account.name, passwordHash } })
      .returning({ id: users.id });
    if (!user) throw new Error(`Could not create ${account.email}`);
    ids[account.role] = user.id;
  }

  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, demoProjectId));
  if (!existing) {
    await createProject(db, ids.owner!, { id: demoProjectId, name: page.title, page });
  }
  for (const account of seedAccounts) {
    await addProjectMember(db, demoProjectId, ids[account.role]!, account.role);
  }
}
