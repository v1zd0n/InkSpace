import { CircleHelp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { paths } from '../paths';
import type { HelpArticleId } from './articles';

/**
 * "Помощ: <тема>" beside a panel: the article of the help about it, in a new tab, so nothing
 * open in the studio is left. Says that it opens a new tab.
 */
export function HelpLink({ article }: { article: HelpArticleId }) {
  const { t } = useTranslation();
  return (
    <a href={paths.helpArticle(article)} target="_blank" rel="noopener" className="help-link">
      <CircleHelp className="icon" aria-hidden="true" />
      {t('help.link', { topic: t(`help.articles.${article}.title`) })}
      <span className="visually-hidden"> {t('help.linkNewTab')}</span>
    </a>
  );
}
