import type { TFunction } from 'i18next';

import type { HelpArticleId } from './articles';

export interface HelpSection {
  title: string;
  text: string;
}

/** The sections of an article, in order, from the locales. */
export function articleSections(t: TFunction, id: HelpArticleId): [string, HelpSection][] {
  const sections: unknown = t(`help.articles.${id}.sections`, { returnObjects: true });
  if (!sections || typeof sections !== 'object') return [];
  return Object.entries(sections as Record<string, HelpSection>);
}

/** Everything an article says, for the search. */
export function articleText(t: TFunction, id: HelpArticleId): string {
  return [
    t(`help.articles.${id}.title`),
    t(`help.articles.${id}.summary`),
    t(`help.articles.${id}.keywords`),
    ...articleSections(t, id).flatMap(([, section]) => [section.title, section.text]),
  ].join(' ');
}
