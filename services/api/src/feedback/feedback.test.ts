import { createRateLimiter } from '@ssb/runtime';
import { describe, expect, it } from 'vitest';

import { feedback } from '../db/schema.js';
import { type Mailer, memoryMailer } from '../mail.js';
import { registerUser, useTestApp } from '../test/helpers.js';
import { feedbackEmail, normalizeReport } from './feedback.js';

const report = {
  kind: 'accessibility',
  message: 'Бутонът „Публикувай“ не се чете от екранния четец.',
  page: '/p/demo/edit',
  assistiveTech: 'NVDA 2026.1',
  email: 'Ana@Example.com',
};

describe('feedback helpers', () => {
  it('turns blank optional answers into no answer', () => {
    expect(
      normalizeReport({ kind: 'accessibility', message: 'Текст', page: '', email: null }),
    ).toEqual({
      kind: 'accessibility',
      message: 'Текст',
      page: null,
      assistiveTech: null,
      email: null,
    });
  });

  it('writes the team an email with the whole report and how to answer', () => {
    const receipt = { id: 'r-1', receivedAt: '2026-11-09T10:00:00.000Z' };
    const email = feedbackEmail(
      'a11y@ssb.bg',
      { ...report, kind: 'accessibility', email: 'ana@example.com' },
      receipt,
    );
    expect(email.to).toBe('a11y@ssb.bg');
    expect(email.subject).toBe(`Accessibility report: ${report.message}`);
    expect(email.text).toContain('Report r-1, received 2026-11-09T10:00:00.000Z.');
    expect(email.text).toContain(report.message);
    expect(email.text).toContain('Where: /p/demo/edit');
    expect(email.text).toContain('Assistive technology: NVDA 2026.1');
    expect(email.text).toContain('Answer within 10 working days to: ana@example.com');

    const anonymous = feedbackEmail(
      'a11y@ssb.bg',
      {
        kind: 'accessibility',
        message: 'x'.repeat(80),
        page: null,
        assistiveTech: null,
        email: null,
      },
      receipt,
    );
    expect(anonymous.subject).toBe(`Accessibility report: ${'x'.repeat(59)}…`);
    expect(anonymous.text).toContain('Where: (not given)');
    expect(anonymous.text).toContain('The person asked for no answer.');
  });
});

describe('POST /feedback', () => {
  const mailer = memoryMailer();
  const context = useTestApp({ mailer, feedbackEmail: 'a11y@ssb.bg' });

  const send = (payload: object, cookies?: Record<string, string>) =>
    context.app.inject({ method: 'POST', url: '/api/feedback', payload, cookies });

  it('takes a report from anyone, keeps it and emails it to the team', async () => {
    mailer.sent.length = 0;
    const response = await send({ ...report, page: '  ', assistiveTech: null });
    expect(response.statusCode).toBe(201);
    const receipt = response.json<{ id: string; receivedAt: string }>();
    expect(receipt).toEqual({ id: expect.any(String), receivedAt: expect.any(String) });

    const rows = await context.db.select().from(feedback);
    expect(rows).toEqual([
      expect.objectContaining({
        id: receipt.id,
        kind: 'accessibility',
        message: report.message,
        page: null,
        assistiveTech: null,
        email: 'ana@example.com',
        userId: null,
      }),
    ]);
    expect(rows[0]?.createdAt.toISOString()).toBe(receipt.receivedAt);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('a11y@ssb.bg');
    expect(mailer.sent[0]?.text).toContain(receipt.id);
  });

  it('keeps who sent it when someone is logged in', async () => {
    const user = await registerUser(context.app);
    const response = await send({ ...report, email: null }, user.cookies);
    expect(response.statusCode).toBe(201);
    const [row] = await context.db.select().from(feedback);
    expect(row).toMatchObject({ userId: user.id, email: null });
  });

  it('refuses a report without a message, too long, or with a wrong email', async () => {
    const cases: [object, Record<string, string>][] = [
      [{ ...report, message: '   ' }, { message: 'required' }],
      [{ kind: 'accessibility', email: null }, { message: 'required' }],
      [{ ...report, message: 'a'.repeat(2001) }, { message: 'too_long' }],
      [{ ...report, page: 'a'.repeat(301) }, { page: 'too_long' }],
      [{ ...report, assistiveTech: 'a'.repeat(201) }, { assistiveTech: 'too_long' }],
      [{ ...report, email: 'not-an-email' }, { email: 'invalid_email' }],
      [{ ...report, kind: 'design' }, { kind: 'invalid' }],
    ];
    for (const [payload, fields] of cases) {
      const response = await send(payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json()).toMatchObject({ code: 'validation_failed', fields });
    }
    expect(await context.db.select().from(feedback)).toEqual([]);
  });
});

describe('POST /feedback when the email fails or has nowhere to go', () => {
  const failing: Mailer = {
    async send() {
      throw new Error('mail server down');
    },
  };
  const context = useTestApp({ mailer: failing, feedbackEmail: 'a11y@ssb.bg' });

  it('still keeps the report and thanks the sender', async () => {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/feedback',
      payload: report,
    });
    expect(response.statusCode).toBe(201);
    expect(await context.db.select().from(feedback)).toHaveLength(1);
  });
});

describe('POST /feedback without the team address', () => {
  const mailer = memoryMailer();
  const context = useTestApp({ mailer });

  it('only keeps the report', async () => {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/feedback',
      payload: report,
    });
    expect(response.statusCode).toBe(201);
    expect(await context.db.select().from(feedback)).toHaveLength(1);
    expect(mailer.sent).toEqual([]);
  });
});

describe('POST /feedback from one address again and again', () => {
  const context = useTestApp({
    feedbackAttempts: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    trustProxy: true,
  });

  const send = (address: string) =>
    context.app.inject({
      method: 'POST',
      url: '/api/feedback',
      headers: { 'x-forwarded-for': address },
      payload: report,
    });

  it('refuses an address after its reports are used up, and only that address', async () => {
    expect((await send('203.0.113.7')).statusCode).toBe(201);
    expect((await send('203.0.113.7')).statusCode).toBe(201);
    const refused = await send('203.0.113.7');
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: 'too_many_attempts', retryAfterSeconds: 60 });
    expect(refused.headers['retry-after']).toBe('60');
    expect(await context.db.select().from(feedback)).toHaveLength(2);
    expect((await send('198.51.100.20')).statusCode).toBe(201);
  });
});
