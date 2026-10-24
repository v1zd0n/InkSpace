import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';

import { Logo } from '../components/Logo';
import { mainContentId } from '../components/SkipLink';
import { chapterId, chapters } from '../landing/chapters';
import { paths } from '../paths';
import { DeskMenu } from './DeskMenu';

/**
 * Layout for pages that need no login: start, login, registration, the accessibility statement,
 * "not found" and errors. No bar across the top: the name on a paper label in one corner and the
 * menu – a pad of sticky notes – in the other; on the start page the menu also lists its chapters.
 */
export function PublicLayout({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const onStart = useLocation().pathname === paths.home;
  const startChapters = onStart
    ? chapters.map((chapter) => ({
        id: chapterId(chapter),
        label: t(`landing.chapters.${chapter}`),
      }))
    : undefined;

  return (
    <div className="public-layout">
      <header className="desk-header">
        <Link to={paths.home} className="desk-brand">
          <Logo />
        </Link>
        <DeskMenu chapters={startChapters} />
      </header>
      <main id={mainContentId} tabIndex={-1} className="public-layout__main">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
