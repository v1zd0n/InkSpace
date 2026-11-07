import type { Block } from '@ssb/schema';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { moduleRecords, pages, projects } from '../db/schema.js';
import { notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';

/** Where the contact form module keeps its messages (services/runtime). */
const moduleId = 'contact-form';
const collection = 'submissions';

/** How many messages one list gives at most; the newest. */
export const submissionListLimit = 500;

export interface FormSettingsView {
  /** Where the messages go; null while none is set (they then go to the owner's account). */
  recipient: string | null;
}

export interface FormSummaryView {
  id: string;
  pageId: string;
  pageTitle: string;
  submissions: number;
}

export interface SubmissionView {
  id: string;
  formId: string;
  receivedAt: string;
  name: string;
  email: string;
  message: string;
}

/** Every contact-form block of a page, in the order the page shows them. */
export function contactFormsOf(block: Block): Block[] {
  return [
    ...(block.type === 'contact-form' ? [block] : []),
    ...block.children.flatMap(contactFormsOf),
  ];
}

async function recipientOf(db: Database, projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ recipient: projects.formRecipient })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!row) throw notFound('Project');
  return row.recipient;
}

export async function getFormSettings(
  db: Database,
  userId: string,
  projectId: string,
): Promise<FormSettingsView> {
  await requireRole(db, userId, projectId, 'viewer');
  return { recipient: await recipientOf(db, projectId) };
}

/** Sets where the messages go (trimmed, lower case); null sends them to the owner again. */
export async function saveFormSettings(
  db: Database,
  userId: string,
  projectId: string,
  settings: FormSettingsView,
): Promise<FormSettingsView> {
  await requireRole(db, userId, projectId, 'editor');
  const recipient = settings.recipient?.trim().toLowerCase() || null;
  await db.update(projects).set({ formRecipient: recipient }).where(eq(projects.id, projectId));
  return { recipient };
}

/** The forms on the site's saved pages, each with how many messages it got. */
async function formsOf(db: Database, projectId: string) {
  const rows = await db
    .select({ document: pages.document })
    .from(pages)
    .where(eq(pages.projectId, projectId))
    .orderBy(asc(pages.position), asc(pages.id));
  return rows.flatMap(({ document }) =>
    contactFormsOf(document.root).map((form) => ({
      id: form.id,
      pageId: document.id,
      pageTitle: document.title,
    })),
  );
}

export async function listForms(
  db: Database,
  userId: string,
  projectId: string,
): Promise<{ recipient: string | null; items: FormSummaryView[] }> {
  await requireRole(db, userId, projectId, 'viewer');
  const forms = await formsOf(db, projectId);
  const formIdOf = sql<string>`${moduleRecords.data}->>'formId'`;
  const counts = await db
    .select({ formId: formIdOf, count: sql<number>`count(*)::int` })
    .from(moduleRecords)
    .where(
      and(
        eq(moduleRecords.projectId, projectId),
        eq(moduleRecords.moduleId, moduleId),
        eq(moduleRecords.collection, collection),
      ),
    )
    .groupBy(formIdOf);
  const countOf = new Map(counts.map((row) => [row.formId, row.count]));
  return {
    recipient: await recipientOf(db, projectId),
    items: forms.map((form) => ({ ...form, submissions: countOf.get(form.id) ?? 0 })),
  };
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * The messages of one form of the site, newest first. They are what visitors wrote about
 * themselves, so only editors and owners read them.
 */
export async function listSubmissions(
  db: Database,
  userId: string,
  projectId: string,
  formId: string,
): Promise<SubmissionView[]> {
  await requireRole(db, userId, projectId, 'editor');
  const forms = await formsOf(db, projectId);
  if (!forms.some((form) => form.id === formId)) throw notFound('Form');
  const rows = await db
    .select()
    .from(moduleRecords)
    .where(
      and(
        eq(moduleRecords.projectId, projectId),
        eq(moduleRecords.moduleId, moduleId),
        eq(moduleRecords.collection, collection),
        sql`${moduleRecords.data}->>'formId' = ${formId}`,
      ),
    )
    .orderBy(desc(moduleRecords.createdAt), desc(moduleRecords.id))
    .limit(submissionListLimit);
  return rows.map((row) => ({
    id: row.id,
    formId,
    receivedAt: row.createdAt.toISOString(),
    name: text(row.data.name),
    email: text(row.data.email),
    message: text(row.data.message),
  }));
}
