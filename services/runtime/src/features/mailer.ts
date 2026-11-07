export interface Email {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

/**
 * Sends email. The real provider (SMTP or an email API, with its key in `.env`) goes behind
 * this interface later; tests and development use `memoryMailer`.
 */
export interface Mailer {
  send(email: Email): Promise<void>;
}

/** Keeps the emails in a list instead of sending them. */
export function memoryMailer(): Mailer & { sent: Email[] } {
  const sent: Email[] = [];
  return {
    sent,
    async send(email) {
      sent.push(structuredClone(email));
    },
  };
}

/** Prints the emails to the console: for trying the runtime locally. */
export function consoleMailer(log: (line: string) => void = console.log): Mailer {
  return {
    async send(email) {
      log(`[email] to ${email.to}: ${email.subject}\n${email.text}`);
    },
  };
}
