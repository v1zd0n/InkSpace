import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';

/** Layout for pages that need no login: login, registration, "not found" and error pages. */
export function PublicLayout({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();

  return (
    <div className="public-layout">
      <header className="app-header">
        <Link to={paths.home} className="app-header__brand">
          {t('app.name')}
        </Link>
        <div className="app-header__end">
          <LanguageSwitcher />
        </div>
      </header>
      <main id={mainContentId} tabIndex={-1} className="public-layout__main">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
