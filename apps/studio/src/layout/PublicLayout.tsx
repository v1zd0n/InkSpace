import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { Logo } from '../components/Logo';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';

/** Layout for pages that need no login: login, registration, "not found" and error pages. */
export function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="public-layout">
      <header className="app-header">
        <Link to={paths.home} className="app-header__brand">
          <Logo />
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
