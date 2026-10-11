import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Sets the browser tab title, e.g. "Моите проекти · Sketch Site Builder". Call it only from
 * leaf pages: parent effects run after child effects and would overwrite the title.
 */
export function useDocumentTitle(page: string): void {
  const { t } = useTranslation();
  const title = t('app.documentTitle', { page });

  useEffect(() => {
    document.title = title;
  }, [title]);
}
