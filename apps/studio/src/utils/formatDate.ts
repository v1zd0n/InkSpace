const locales: Readonly<Record<string, string>> = { bg: 'bg-BG', en: 'en-GB' };

/** A date in words, e.g. "8 октомври 2026 г.", which reads better than digits for most people. */
export function formatDate(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(locales[language] ?? language, { dateStyle: 'long' }).format(
    new Date(isoDate),
  );
}

/** A date in words with the time in the person's time zone, e.g. "1 март 2027 г. в 10:00". */
export function formatDateTime(isoDate: string, language: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locales[language] ?? language, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(isoDate));
}
