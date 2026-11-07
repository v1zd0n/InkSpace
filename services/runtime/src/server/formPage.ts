/**
 * The page a visitor sees after sending a plain HTML form (a published site has no JavaScript):
 * one heading that says what happened and a link back to the page they came from. Without it the
 * browser would show the raw JSON answer.
 */

export type PageLanguage = 'bg' | 'en';

const texts = {
  bg: {
    sent: 'Благодарим! Съобщението ви е изпратено.',
    invalid: 'Съобщението не е изпратено: проверете полетата и опитайте отново.',
    tooMany: 'Изпратихте много съобщения наведнъж. Опитайте отново след минута.',
    failed: 'Съобщението не можа да бъде изпратено. Опитайте отново по-късно.',
    back: 'Обратно към сайта',
  },
  en: {
    sent: 'Thank you! Your message has been sent.',
    invalid: 'Your message was not sent: check the fields and try again.',
    tooMany: 'You sent many messages at once. Try again in a minute.',
    failed: 'Your message could not be sent. Try again later.',
    back: 'Back to the site',
  },
} as const;

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

/** What a status means for the visitor. */
function messageOf(status: number, language: PageLanguage): string {
  const text = texts[language];
  if (status >= 200 && status < 300) return text.sent;
  if (status === 400) return text.invalid;
  if (status === 429) return text.tooMany;
  return text.failed;
}

/**
 * The address to go back to: the page the form was on when it is one of the site's own
 * addresses, else the site's home page, else nothing.
 */
export function backAddress(referer: string | undefined, origins: string[]): string | null {
  if (referer) {
    try {
      if (origins.includes(new URL(referer).origin)) return referer;
    } catch {
      // Not an address: fall through to the home page.
    }
  }
  return origins[0] ? `${origins[0]}/` : null;
}

export function formAnswerPage(status: number, language: PageLanguage, back: string | null) {
  const text = texts[language];
  const message = messageOf(status, language);
  const link = back ? `<p><a href="${escape(back)}">← ${escape(text.back)}</a></p>` : '';
  return (
    `<!doctype html><html lang="${language}"><head><meta charset="utf-8">` +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<meta name="robots" content="noindex"><title>${escape(message)}</title>` +
    '<style>body{font:1.125rem/1.5 system-ui,sans-serif;max-width:36rem;margin:4rem auto;' +
    'padding:0 1rem;color:#1a1a1a;background:#fff}a{color:#0b57d0}' +
    'a:focus-visible{outline:3px solid #0b57d0;outline-offset:2px}</style></head>' +
    `<body><main><h1>${escape(message)}</h1>${link}</main></body></html>`
  );
}
