import { createTransport } from 'nodemailer';

import type { Email, Mailer } from './mailer.js';

/** An SMTP server that sends our email (any provider: Brevo, Mailjet, Gmail, a school's own). */
export interface SmtpSettings {
  host: string;
  /** 587 (STARTTLS, the usual one) or 465 (TLS from the start). */
  port: number;
  /** Without a user the server is used without logging in (a local relay). */
  user: string | null;
  password: string | null;
  /** The sender people see, e.g. `Sketch Site Builder <no-reply@example.bg>`. */
  from: string;
}

/** What nodemailer needs to reach the server; never plain text over the internet. */
export function transportOptions(settings: SmtpSettings) {
  return {
    host: settings.host,
    port: settings.port,
    // Port 465 speaks TLS at once; every other port must switch to TLS (STARTTLS) before login.
    secure: settings.port === 465,
    requireTLS: settings.port !== 465,
    ...(settings.user && { auth: { user: settings.user, pass: settings.password ?? '' } }),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  };
}

/** The message of an email from our sender; answers go to `replyTo` when there is one. */
export function mailOptions(from: string, email: Email) {
  return {
    from,
    to: email.to,
    subject: email.subject,
    text: email.text,
    ...(email.replyTo && { replyTo: email.replyTo }),
  };
}

/** The part of a nodemailer transport the mailer uses (a stand-in in tests). */
export interface MailTransport {
  sendMail(message: ReturnType<typeof mailOptions>): Promise<unknown>;
}

/**
 * Sends email through SMTP. A failure is thrown, so the caller decides: a contact form keeps
 * the message anyway, a team invitation says it could not be sent.
 */
export function smtpMailer(
  settings: SmtpSettings,
  transport: MailTransport = createTransport(transportOptions(settings)),
): Mailer {
  return {
    async send(email) {
      await transport.sendMail(mailOptions(settings.from, email));
    },
  };
}
