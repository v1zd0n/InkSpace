import { FolderOpen, LogOut, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Form, Link, NavLink, Outlet } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { DisplaySettingsButton } from '../display/DisplaySettings';
import { Logo } from '../components/Logo';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';

/** Two letters for the avatar, e.g. "ДП" for "Демо потребител". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : [parts[0]];
  return letters
    .map((part) => part?.[0] ?? '')
    .join('')
    .toLocaleUpperCase();
}

/** Layout for logged-in pages outside the editor: projects, the wizard and management. */
export function AppLayout() {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);

  return (
    <div className="app-layout">
      <header className="app-header">
        <Link to={paths.projects} className="app-header__brand">
          <Logo />
        </Link>
        <nav aria-label={t('nav.label')} className="app-header__nav">
          <ul className="inline-list">
            <li>
              <NavLink to={paths.projects} end className="nav-link">
                <FolderOpen className="icon" aria-hidden="true" />
                {t('nav.projects')}
              </NavLink>
            </li>
            <li>
              <NavLink to={paths.newSite} className="nav-link">
                <Sparkles className="icon" aria-hidden="true" />
                {t('nav.newSite')}
              </NavLink>
            </li>
          </ul>
        </nav>
        <div className="app-header__end">
          <DisplaySettingsButton />
          <LanguageSwitcher />
          {user && (
            <p className="app-header__user">
              <span className="avatar" aria-hidden="true">
                {initials(user.name)}
              </span>
              <span className="app-header__user-name">
                {t('nav.signedInAs', { name: user.name })}
              </span>
            </p>
          )}
          <Form method="post" action={paths.logout}>
            <button type="submit" className="button button--ghost">
              <LogOut className="icon" aria-hidden="true" />
              {t('nav.logout')}
            </button>
          </Form>
        </div>
      </header>
      <main id={mainContentId} tabIndex={-1} className="app-layout__main">
        <Outlet />
      </main>
    </div>
  );
}
