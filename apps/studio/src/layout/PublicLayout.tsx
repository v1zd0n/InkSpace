import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DisplaySettingsButton } from '../display/DisplaySettings';
import { Logo } from '../components/Logo';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';

/** The way in from every public page: log in and create an account, or the projects. */
function AccountLinks() {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);

  if (user) {
    return (
      <Link to={paths.projects} className="button button--primary button--small">
        {t('nav.projects')}
      </Link>
    );
  }
  return (
    <nav aria-label={t('nav.label')} className="app-header__account">
      <ul className="inline-list">
        <li>
          <NavLink to={paths.login} className="nav-link">
            {t('nav.login')}
          </NavLink>
        </li>
        <li>
          <Link to={paths.register} className="button button--primary button--small">
            {t('nav.register')}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** Layout for pages that need no login: start, login, registration, "not found" and errors. */
export function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="public-layout">
      <header className="app-header">
        <Link to={paths.home} className="app-header__brand">
          <Logo />
        </Link>
        <div className="app-header__end app-header__end--public">
          <DisplaySettingsButton />
          <LanguageSwitcher />
          <AccountLinks />
        </div>
      </header>
      <main id={mainContentId} tabIndex={-1} className="public-layout__main">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
