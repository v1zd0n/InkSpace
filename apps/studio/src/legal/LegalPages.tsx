import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { usePageMeta } from '../seo/usePageMeta';

/** When the privacy page and the terms were last changed (ISO date); update it with every change. */
export const legalDate = '2026-12-03';

/** One part of a legal page as the locales keep it: a heading, its text, and maybe a list. */
export interface LegalSection {
  title: string;
  text: string;
  items?: Record<string, string>;
  after?: string;
}

/** The sections of the privacy page or the terms, in order, from the locales. */
export function legalSections(t: TFunction, page: 'privacy' | 'terms'): [string, LegalSection][] {
  const sections: unknown = t(`legal.${page}.sections`, { returnObjects: true });
  if (!sections || typeof sections !== 'object') return [];
  return Object.entries(sections as Record<string, LegalSection>);
}

/** The privacy page or the terms: plain text sections, the date and the way to reach us. */
function LegalPage({ page }: { page: 'privacy' | 'terms' }) {
  const { t, i18n } = useTranslation();
  useDocumentTitle(t(`legal.${page}.title`));
  usePageMeta({ description: t(`legal.${page}.lead`) });
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(
    new Date(`${legalDate}T12:00:00Z`),
  );
  const other = page === 'privacy' ? 'terms' : 'privacy';

  return (
    <article className="statement">
      <PageHeading>{t(`legal.${page}.title`)}</PageHeading>
      <p className="statement__lead">{t(`legal.${page}.lead`)}</p>

      {legalSections(t, page).map(([id, section]) => (
        <section key={id} aria-labelledby={`${page}-${id}`}>
          <h2 id={`${page}-${id}`}>{section.title}</h2>
          <p>{section.text}</p>
          {section.items && (
            <ul>
              {Object.entries(section.items).map(([key, item]) => (
                <li key={key}>{item}</li>
              ))}
            </ul>
          )}
          {section.after && <p>{section.after}</p>}
        </section>
      ))}

      <section aria-labelledby={`${page}-contact`}>
        <h2 id={`${page}-contact`}>{t('legal.contact.title')}</h2>
        <p>
          {t('legal.contact.text')}{' '}
          <Link to={`${paths.accessibility}#statement-report`}>{t('legal.contact.link')}</Link>
        </p>
        <p>
          <Link to={paths[other]}>{t(`legal.${other}.title`)}</Link>
        </p>
      </section>

      <p className="statement__date">{t('legal.date', { date })}</p>
    </article>
  );
}

/** What InkSpace keeps about people, why, for how long, who else sees it, and the cookies. */
export function PrivacyPage() {
  return <LegalPage page="privacy" />;
}

/** The rules for using InkSpace, including how to report a site that breaks them. */
export function TermsPage() {
  return <LegalPage page="terms" />;
}
