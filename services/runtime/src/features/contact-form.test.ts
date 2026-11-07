import { describe, expect, it } from 'vitest';

import { dispatch } from '../modules/dispatch.js';
import { createModuleRegistry } from '../modules/registry.js';
import { memoryModuleStore } from '../modules/store.js';
import type { SiteModules } from '../modules/types.js';
import { contactFormModule, submissionsCsv } from './contact-form.js';
import { memoryMailer, type Mailer } from './mailer.js';

const site = (settings: object = { recipient: 'owner@example.bg' }): SiteModules => ({
  siteId: 'site-1',
  modules: { 'contact-form': { enabled: true, settings } },
});

const message = {
  formId: 'block-form-1',
  name: 'Мария Петрова',
  email: 'maria@example.bg',
  message: 'Имате ли хляб без глутен?',
};

function setup(mailer: Mailer = memoryMailer()) {
  let tick = 0;
  const store = memoryModuleStore(() => new Date(Date.UTC(2026, 9, 29, 10, 0, tick++)));
  const registry = createModuleRegistry([contactFormModule({ mailer })]);
  const call = (path: string, init: Partial<Parameters<typeof dispatch>[3]> = {}, s = site()) =>
    dispatch(registry, store, s, { moduleId: 'contact-form', method: 'GET', path, ...init });
  return { store, registry, mailer, call };
}

describe('contact form: sending', () => {
  it('keeps the message and emails it to the owner with the sender as reply-to', async () => {
    const mailer = memoryMailer();
    const { call } = setup(mailer);
    const answer = await call('/submit', { method: 'POST', body: message });
    expect(answer).toEqual({ status: 201, body: { ok: true } });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: 'owner@example.bg',
      replyTo: 'maria@example.bg',
      subject: expect.stringContaining('Мария Петрова'),
      text: expect.stringContaining('Имате ли хляб без глутен?'),
    });
  });

  it('takes the form id from the address when the form does not send it (published sites)', async () => {
    const { call } = setup();
    const { formId, ...fields } = message;
    const sent = await call('/submit', { method: 'POST', body: fields, query: { formId } });
    expect(sent.status).toBe(201);
    const list = await call('/submissions', { scope: 'manage', query: { formId } });
    expect((list.body as { items: { formId: string }[] }).items[0]?.formId).toBe(formId);

    const without = await call('/submit', { method: 'POST', body: fields });
    expect(without).toMatchObject({
      status: 400,
      body: { code: 'validation_failed', fields: { formId: 'invalid_type' } },
    });
  });

  it('keeps the message without an email while no recipient is set', async () => {
    const mailer = memoryMailer();
    const { call } = setup(mailer);
    const answer = await call(
      '/submit',
      { method: 'POST', body: message },
      site({ recipient: null }),
    );
    expect(answer.status).toBe(201);
    expect(mailer.sent).toHaveLength(0);
    const list = await call('/submissions', { scope: 'manage' }, site({ recipient: null }));
    expect((list.body as { items: unknown[] }).items).toHaveLength(1);
  });

  it('keeps the message when the email fails, so nothing is lost', async () => {
    const failing: Mailer = {
      send: async () => {
        throw new Error('mail server down');
      },
    };
    const { call } = setup(failing);
    expect((await call('/submit', { method: 'POST', body: message })).status).toBe(201);
    const list = await call('/submissions', { scope: 'manage' });
    expect((list.body as { items: unknown[] }).items).toHaveLength(1);
  });

  it('checks the fields like the form block does', async () => {
    const { call } = setup();
    const bad = await call('/submit', {
      method: 'POST',
      body: { ...message, email: 'not-an-email', message: 'x'.repeat(5001), name: '' },
    });
    expect(bad.status).toBe(400);
    expect(Object.keys((bad.body as { fields: object }).fields).sort()).toEqual([
      'email',
      'message',
      'name',
    ]);
  });

  it('trims the fields and removes line breaks from the name (no header injection)', async () => {
    const mailer = memoryMailer();
    const { call } = setup(mailer);
    await call('/submit', {
      method: 'POST',
      body: { ...message, name: '  Мария\r\nBcc: all@example.com ' },
    });
    expect(mailer.sent[0]!.subject).not.toMatch(/[\r\n]/);
    const list = await call('/submissions', { scope: 'manage' });
    expect((list.body as { items: { name: string }[] }).items[0]!.name).toBe(
      'Мария Bcc: all@example.com',
    );
  });

  it('has no public way to read the messages', async () => {
    const { call } = setup();
    expect((await call('/submissions')).status).toBe(404);
  });
});

describe('contact form: management', () => {
  it('lists the messages newest first, per form, in the API’s Submission shape', async () => {
    const { call } = setup();
    await call('/submit', { method: 'POST', body: message });
    await call('/submit', { method: 'POST', body: { ...message, name: 'Иван' } });
    await call('/submit', { method: 'POST', body: { ...message, formId: 'other', name: 'Ани' } });

    const all = await call('/submissions', { scope: 'manage' });
    const items = (all.body as { items: { name: string }[] }).items;
    expect(items.map((item) => item.name)).toEqual(['Ани', 'Иван', 'Мария Петрова']);
    expect(items[1]).toEqual({
      id: expect.any(String),
      formId: 'block-form-1',
      receivedAt: '2026-10-29T10:00:01.000Z',
      name: 'Иван',
      email: 'maria@example.bg',
      message: 'Имате ли хляб без глутен?',
    });

    const one = await call('/submissions', { scope: 'manage', query: { formId: 'other' } });
    expect((one.body as { items: unknown[] }).items).toHaveLength(1);
  });

  it('exports the messages as a CSV file', async () => {
    const { call } = setup();
    await call('/submit', { method: 'POST', body: message });
    const csv = await call('/submissions/csv', { scope: 'manage' });
    expect(csv.status).toBe(200);
    expect(csv.headers).toMatchObject({
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="submissions.csv"',
    });
    expect(csv.body).toContain('Мария Петрова');
  });

  it('counts the messages per form for the panel', async () => {
    const { call, registry, store } = setup();
    await call('/submit', { method: 'POST', body: message });
    await call('/submit', { method: 'POST', body: message });
    expect(await registry.panelData('contact-form', site(), store)).toEqual({
      recipient: 'owner@example.bg',
      forms: { 'block-form-1': 2 },
      total: 2,
    });
  });
});

describe('submissionsCsv', () => {
  it('writes a header, CRLF lines, quotes where needed and a BOM for spreadsheet programs', () => {
    const csv = submissionsCsv([
      {
        id: '1',
        formId: 'f',
        receivedAt: '2026-10-29T10:00:00.000Z',
        name: 'Петров, Иван',
        email: 'i@example.bg',
        message: 'Ред 1\nРед "2"',
      },
    ]);
    expect(csv).toBe(
      '﻿receivedAt,formId,name,email,message\r\n' +
        '2026-10-29T10:00:00.000Z,f,"Петров, Иван",i@example.bg,"Ред 1\nРед ""2"""\r\n',
    );
  });

  it('defuses cells a spreadsheet would run as a formula', () => {
    const csv = submissionsCsv([
      {
        id: '1',
        formId: 'f',
        receivedAt: 'x',
        name: '=HYPERLINK("http://evil")',
        email: '+1@example.bg',
        message: '@SUM(A1)',
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`'+1@example.bg`);
    expect(csv).toContain(`'@SUM(A1)`);
  });
});
