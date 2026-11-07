import { z } from 'zod';

import { defineModule } from '../modules/define.js';
import type { StoredRecord } from '../modules/types.js';
import type { Mailer } from './mailer.js';

/** One message, in the API's `Submission` shape (docs/api/openapi.yaml). */
export interface Submission {
  id: string;
  formId: string;
  receivedAt: string;
  name: string;
  email: string;
  message: string;
}

/** One line of text: trimmed, line breaks and other control characters become spaces. */
const oneLine = (max: number) =>
  z
    .string()
    .transform((text) => text.replace(/\p{Cc}+/gu, ' ').trim())
    .pipe(z.string().min(1).max(max));

// The same limits as the contact-form block's fields (packages/blocks).
const formIdSchema = oneLine(100);

const submissionBody = z.object({
  /** The block's id; a published form sends it in the address (`?formId=`) instead. */
  formId: formIdSchema.optional(),
  name: oneLine(100),
  email: z.string().trim().max(254).pipe(z.email()),
  message: z.string().trim().min(1).max(5000),
});

const settings = z.object({
  /** Where the messages go; null while the owner has not set it. */
  recipient: z.email().max(254).nullable(),
  /** The language of the email to the owner. */
  language: z.enum(['bg', 'en']),
});

const strings = {
  bg: {
    subject: (name: string) => `Ново съобщение от сайта: ${name}`,
    body: (s: Submission) =>
      `${s.name} <${s.email}> ви писа през формата за контакт:\n\n${s.message}\n\n` +
      'Отговорете на този имейл, за да пишете направо на подателя.',
  },
  en: {
    subject: (name: string) => `New message from your site: ${name}`,
    body: (s: Submission) =>
      `${s.name} <${s.email}> wrote through the contact form:\n\n${s.message}\n\n` +
      'Reply to this email to write to the sender directly.',
  },
};

const toSubmission = (record: StoredRecord): Submission => ({
  id: record.id,
  receivedAt: record.createdAt.toISOString(),
  ...(record.data as Omit<Submission, 'id' | 'receivedAt'>),
});

/** Contact form messages: kept per site, emailed to the owner, listed and exported. */
export function contactFormModule({ mailer }: { mailer: Mailer }) {
  return defineModule({
    id: 'contact-form',
    labels: {
      bg: {
        name: 'Форма за контакт',
        description: 'Съобщенията от посетителите се пазят и идват на вашия имейл.',
      },
      en: {
        name: 'Contact form',
        description: 'Messages from visitors are kept and sent to your email.',
      },
    },
    blocks: ['contact-form'],
    settings,
    defaultSettings: { recipient: null, language: 'bg' },
    routes: (r) => [
      r.post('/submit', submissionBody, async ({ body, query }, ctx) => {
        const formId = body.formId ?? formIdSchema.safeParse(query.formId).data;
        if (!formId) {
          return {
            status: 400,
            body: { code: 'validation_failed', fields: { formId: 'invalid_type' } },
          };
        }
        const record = await ctx.store.insert('submissions', { ...body, formId });
        const recipient = ctx.settings.recipient;
        if (recipient) {
          const submission = toSubmission(record);
          const text = strings[ctx.settings.language];
          try {
            await mailer.send({
              to: recipient,
              replyTo: submission.email,
              subject: text.subject(submission.name),
              text: text.body(submission),
            });
          } catch (error) {
            // The message is kept and shown in the Management tab even when the email fails.
            console.error(`contact form email for site ${ctx.siteId} failed`, error);
          }
        }
        return { status: 201, body: { ok: true } };
      }),
    ],
    manage: (r) => [
      r.get('/submissions', async ({ query }, ctx) => ({
        status: 200,
        body: { items: await submissions(ctx.store, query.formId) },
      })),
      r.get('/submissions/csv', async ({ query }, ctx) => ({
        status: 200,
        body: submissionsCsv(await submissions(ctx.store, query.formId)),
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="submissions.csv"',
        },
      })),
    ],
    panel: {
      async load(ctx) {
        const all = await submissions(ctx.store);
        const forms: Record<string, number> = {};
        for (const item of all) forms[item.formId] = (forms[item.formId] ?? 0) + 1;
        return { recipient: ctx.settings.recipient, forms, total: all.length };
      },
    },
  });
}

async function submissions(
  store: { list(collection: string, options?: { limit?: number }): Promise<StoredRecord[]> },
  formId?: string,
): Promise<Submission[]> {
  const all = (await store.list('submissions', { limit: 10_000 })).map(toSubmission);
  return formId ? all.filter((item) => item.formId === formId) : all;
}

/**
 * RFC 4180 CSV with a BOM, so Excel reads the Cyrillic letters. A cell starting with `=`, `+`,
 * `-`, `@`, a tab or a carriage return gets a `'` first, so no spreadsheet runs it as a formula.
 */
export function submissionsCsv(items: Submission[]): string {
  const columns = ['receivedAt', 'formId', 'name', 'email', 'message'] as const;
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const lines = [
    columns.join(','),
    ...items.map((item) => columns.map((c) => cell(item[c])).join(',')),
  ];
  return `${String.fromCharCode(0xfeff)}${lines.join('\r\n')}\r\n`;
}
