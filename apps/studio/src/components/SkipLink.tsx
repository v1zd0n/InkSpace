import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';

/** Every layout puts its main content in an element with this id. */
export const mainContentId = 'main-content';

/** First focusable element on every page: jumps over the header straight to the main content. */
export function SkipLink() {
  const { t } = useTranslation();

  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const main = document.getElementById(mainContentId);
    if (!main) return;
    // Focus directly instead of following the #hash, so the router's URL stays clean.
    event.preventDefault();
    main.focus();
  }

  return (
    <a href={`#${mainContentId}`} className="skip-link" onClick={skip}>
      {t('common.skipToContent')}
    </a>
  );
}
