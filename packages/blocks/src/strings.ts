/** Texts the published site itself shows, in the site's language (not the studio's). */
export interface SiteStrings {
  readonly skipToContent: string;
  readonly opensInNewTab: string;
  readonly imagePlaceholder: string;
  readonly mainMenu: string;
  readonly filterCollection: string;
  readonly allCollections: string;
  readonly countdown: {
    readonly starts: string;
    readonly days: string;
    readonly hours: string;
    readonly minutes: string;
  };
  readonly videoPlaceholder: string;
  readonly videoLink: string;
  readonly form: {
    readonly name: string;
    readonly email: string;
    readonly message: string;
    /** Said with every required field's label, so it is not shown by colour or a star alone. */
    readonly required: string;
  };
}

export const siteStrings: Readonly<Record<'bg' | 'en', SiteStrings>> = {
  bg: {
    skipToContent: 'Към основното съдържание',
    opensInNewTab: '(отваря се в нов раздел)',
    imagePlaceholder: 'Тук ще има снимка',
    mainMenu: 'Основно меню',
    filterCollection: 'Покажи категория',
    allCollections: 'Всички',
    countdown: { starts: 'Начало', days: 'д', hours: 'ч', minutes: 'мин' },
    videoPlaceholder: 'Тук ще има видео',
    videoLink: 'Гледайте видеото',
    form: { name: 'Име', email: 'Имейл', message: 'Съобщение', required: '(задължително)' },
  },
  en: {
    skipToContent: 'Skip to main content',
    opensInNewTab: '(opens in a new tab)',
    imagePlaceholder: 'An image goes here',
    mainMenu: 'Main menu',
    filterCollection: 'Show category',
    allCollections: 'All',
    countdown: { starts: 'Starts', days: 'd', hours: 'h', minutes: 'min' },
    videoPlaceholder: 'A video goes here',
    videoLink: 'Watch the video',
    form: { name: 'Name', email: 'Email', message: 'Message', required: '(required)' },
  },
};

/** Strings for a site language; Bulgarian when the language has no translation yet. */
export function stringsFor(language: string): SiteStrings {
  const base = language.split('-')[0];
  return base === 'en' ? siteStrings.en : siteStrings.bg;
}
