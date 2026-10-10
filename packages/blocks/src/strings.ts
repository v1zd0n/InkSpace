/** Texts the published site itself shows, in the site's language (not the studio's). */
export interface SiteStrings {
  readonly skipToContent: string;
  readonly opensInNewTab: string;
  readonly imagePlaceholder: string;
}

export const siteStrings: Readonly<Record<'bg' | 'en', SiteStrings>> = {
  bg: {
    skipToContent: 'Към основното съдържание',
    opensInNewTab: '(отваря се в нов раздел)',
    imagePlaceholder: 'Тук ще има снимка',
  },
  en: {
    skipToContent: 'Skip to main content',
    opensInNewTab: '(opens in a new tab)',
    imagePlaceholder: 'An image goes here',
  },
};

/** Strings for a site language; Bulgarian when the language has no translation yet. */
export function stringsFor(language: string): SiteStrings {
  const base = language.split('-')[0];
  return base === 'en' ? siteStrings.en : siteStrings.bg;
}
