import { createTransport } from 'nodemailer';
import { describe, expect, it, vi } from 'vitest';

import { mailOptions, smtpMailer, type SmtpSettings, transportOptions } from './smtp.js';

const settings: SmtpSettings = {
  host: 'smtp.example.bg',
  port: 587,
  user: 'no-reply@example.bg',
  password: 'secret',
  from: 'Sketch Site Builder <no-reply@example.bg>',
};

const email = {
  to: 'ana@example.bg',
  subject: 'Ново съобщение от сайта „Пекарна“',
  text: 'Здравейте!\nИскам да поръчам хляб.',
  replyTo: 'ivan@example.com',
};

describe('SMTP settings', () => {
  it('uses STARTTLS on 587 and TLS at once on 465, and logs in only with a user', () => {
    expect(transportOptions(settings)).toMatchObject({
      host: 'smtp.example.bg',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'no-reply@example.bg', pass: 'secret' },
    });
    expect(transportOptions({ ...settings, port: 465 })).toMatchObject({
      secure: true,
      requireTLS: false,
    });
    expect(transportOptions({ ...settings, user: null, password: null })).not.toHaveProperty(
      'auth',
    );
  });

  it('sends from our address, with answers to the visitor when given', () => {
    expect(mailOptions(settings.from, email)).toEqual({ from: settings.from, ...email });
    expect(mailOptions(settings.from, { ...email, replyTo: undefined })).not.toHaveProperty(
      'replyTo',
    );
  });
});

describe('smtpMailer', () => {
  it('hands the message to the transport and passes its failure on', async () => {
    const sendMail = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('550'));
    const mailer = smtpMailer(settings, { sendMail });
    await mailer.send(email);
    expect(sendMail).toHaveBeenCalledWith({ from: settings.from, ...email });
    await expect(mailer.send(email)).rejects.toThrow('550');
  });

  it('makes a proper message: Bulgarian subject and text, Reply-To, our sender', async () => {
    // nodemailer builds the real message without a server.
    const transport = createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    let raw = '';
    const mailer = smtpMailer(settings, {
      sendMail: async (message) => {
        const info = (await transport.sendMail(message)) as { message: Buffer };
        raw = info.message.toString();
      },
    });
    await mailer.send(email);
    expect(raw).toContain('From: Sketch Site Builder <no-reply@example.bg>');
    expect(raw).toContain('To: ana@example.bg');
    expect(raw).toContain('Reply-To: ivan@example.com');
    // Non-ASCII subjects are encoded, as mail servers need.
    expect(raw).toMatch(/Subject: =\?UTF-8\?/);
    expect(raw).toMatch(/charset=utf-8/i);
  });
});
