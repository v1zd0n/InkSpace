import { registry } from '@ssb/blocks';
import { validate } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { eq } from 'drizzle-orm';

import { hashPassword } from './auth/passwords.js';
import type { Database } from './db/client.js';
import { projects, users } from './db/schema.js';
import { addProjectMember } from './projects/members.js';
import { createProject } from './projects/projects.js';

/**
 * The one test account. People have one role, "user": in their own sites they own everything,
 * so the account may do all an owner, an editor and a viewer may (editors and viewers exist only
 * for people invited into someone else's team). The password is public (services/api/README.md),
 * so the seed never runs in production.
 */
export const seedAccount = {
  name: 'Тестов потребител',
  email: 'test@inkspace.bg',
  password: 'InkSpace-Test-2026',
} as const;

export const demoProjectId = '5e1d0000-0000-4000-8000-000000000001';

/** Creates (or refreshes) the test account and its demo site. Safe to run again. */
export async function seed(
  db: Database,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'The seed creates an account with a public password; it never runs in production.',
    );
  }

  const page = fixtures.smallBusiness;
  const checked = validate(page, registry);
  if (!checked.ok) throw new Error(`The demo page is not valid: ${checked.issues[0]?.message}`);

  const { name, email, password } = seedAccount;
  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .onConflictDoUpdate({ target: users.email, set: { name, passwordHash } })
    .returning({ id: users.id });
  if (!user) throw new Error(`Could not create ${email}`);

  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, demoProjectId));
  if (!existing) {
    await createProject(db, user.id, { id: demoProjectId, name: page.title, page });
  }
  await addProjectMember(db, demoProjectId, user.id, 'owner');
}
