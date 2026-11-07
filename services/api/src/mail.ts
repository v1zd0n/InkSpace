export interface Email {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends e-mail, like the runtime's mailer (services/runtime). The real provider (SMTP or an
 * e-mail API, with its key in `.env`) goes behind this interface later; tests keep the e-mails
 * in memory and development prints them to the log, so the links in them can be opened.
 */
export interface Mailer {
  send(email: Email): Promise<void>;
}

/** Keeps the e-mails in a list instead of sending them. */
export function memoryMailer(): Mailer & { sent: Email[] } {
  const sent: Email[] = [];
  return {
    sent,
    async send(email) {
      sent.push(structuredClone(email));
    },
  };
}

/** Writes the e-mails to a log: for trying the API locally. */
export function logMailer(log: (line: string) => void): Mailer {
  return {
    async send(email) {
      log(`[email] to ${email.to}: ${email.subject}\n${email.text}`);
    },
  };
}
