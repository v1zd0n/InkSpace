import { announce } from '@ssb/a11y';
import { Copy } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useDocumentTitle } from '../components/useDocumentTitle';
import type { HelpArticleId } from '../help/articles';
import { HelpLink } from '../help/HelpLink';
import { useProjectData } from '../projects/loaders';
import type { ApiData } from './useApiData';

/** One panel of the Management tab: an h2 with a sentence about it, and its content. */
export function Panel({
  title,
  intro,
  help,
  children,
}: {
  title: string;
  intro?: string;
  /** The article of the help about this panel, linked under the intro. */
  help?: HelpArticleId;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const headingId = useId();
  useDocumentTitle(t('manage.panelTitle', { panel: title, name: project.name }));

  return (
    // Focus lost from a removed row or a closed dialog goes to the panel's heading.
    <section aria-labelledby={headingId} className="manage-panel enter" data-focus-fallback>
      <h2 id={headingId} className="manage-panel__title" tabIndex={-1} data-focus-fallback-target>
        {title}
      </h2>
      {intro && <p className="manage-panel__intro">{intro}</p>}
      {help && (
        <p className="manage-panel__help">
          <HelpLink article={help} />
        </p>
      )}
      {children}
    </section>
  );
}

/** A part of a panel with its own h3. */
export function PanelPart({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="manage-card">
      <h3 id={headingId} className="manage-card__title">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Loading and failure in words; the content once the data is there. */
export function Loaded<T>({
  data,
  children,
}: {
  data: ApiData<T>;
  children: (value: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (data.status === 'loading') return <p role="status">{t('common.loading')}</p>;
  if (data.status === 'failed') {
    return (
      <p role="alert" className="manage-error">
        {t('manage.loadFailed')}
      </p>
    );
  }
  return <>{children(data.data)}</>;
}

/** Copies a value to the clipboard and says so. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="button button--small"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => announce(t('manage.copied')),
          () => announce(t('manage.copyFailed')),
        );
      }}
    >
      <Copy className="icon" aria-hidden="true" />
      {t('manage.copy')}
    </button>
  );
}

/** A date and time in the studio's language, e.g. "8 октомври 2026 г., 15:35". */
export function useDateTime() {
  const { i18n } = useTranslation();
  return (value: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeStyle: 'short' }).format(
      new Date(value),
    );
}
