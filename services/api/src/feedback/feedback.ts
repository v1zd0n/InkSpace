import type { Database } from '../db/client.js';
import { feedback } from '../db/schema.js';
import type { Email } from '../mail.js';

/**
 * Reports about the studio (`POST /feedback`), sent from the accessibility statement's form by
 * anyone, logged in or not. Every report is kept; when the team's address is set, it is also
 * emailed there, so a person reads it and answers within 10 working days (the statement's
 * promise) when the sender left an email.
 */

export interface FeedbackReport {
  kind: 'accessibility';
  message: string;
  page: string | null;
  assistiveTech: string | null;
  email: string | null;
}

export interface FeedbackReceipt {
  id: string;
  receivedAt: string;
}

/** Blank optional answers count as no answer. */
export function normalizeReport(report: {
  kind: 'accessibility';
  message: string;
  page?: string | null;
  assistiveTech?: string | null;
  email: string | null;
}): FeedbackReport {
  return {
    kind: report.kind,
    message: report.message,
    page: report.page || null,
    assistiveTech: report.assistiveTech || null,
    email: report.email || null,
  };
}

/** Keeps a report, with who sent it when someone was logged in. */
export async function saveFeedback(
  db: Database,
  report: FeedbackReport,
  userId: string | null,
): Promise<FeedbackReceipt> {
  const [row] = await db
    .insert(feedback)
    .values({ ...report, userId })
    .returning({ id: feedback.id, createdAt: feedback.createdAt });
  if (!row) throw new Error('the feedback report was not saved');
  return { id: row.id, receivedAt: row.createdAt.toISOString() };
}

/** The email to the team about a report: everything the person wrote, and how to answer. */
export function feedbackEmail(to: string, report: FeedbackReport, receipt: FeedbackReceipt): Email {
  const lines = [
    `Report ${receipt.id}, received ${receipt.receivedAt}.`,
    '',
    report.message,
    '',
    `Where: ${report.page ?? '(not given)'}`,
    `Assistive technology: ${report.assistiveTech ?? '(not given)'}`,
    report.email
      ? `Answer within 10 working days to: ${report.email}`
      : 'The person asked for no answer.',
  ];
  const firstLine = report.message.split('\n')[0] ?? '';
  const summary = firstLine.length > 60 ? `${firstLine.slice(0, 59)}…` : firstLine;
  return { to, subject: `Accessibility report: ${summary}`, text: lines.join('\n') };
}
