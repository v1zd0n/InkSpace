import { useTranslation } from 'react-i18next';
import { Form, Link, NavLink, Outlet } from 'react-router';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';

/** Layout for logged-in pages outside the editor: projects, the wizard and management. */
export function AppLayout() {
  const { t } = useTranslation();
  const user = useSessionStore((state) => state.user);

  return (
    <div className="app-layout">
      <header className="app-header">
        <Link to={paths.projects} className="app-header__brand">
          {t('app.name')}
        </Link>
        <nav aria-label={t('nav.label')} className="app-header__nav">
          <ul className="inline-list">
            <li>
              <NavLink to={paths.projects} end className="nav-link">
                {t('nav.projects')}
              </NavLink>
            </li>
            <li>
              <NavLink to={paths.newSite} className="nav-link">
                {t('nav.newSite')}
              </NavLink>
            </li>
          </ul>
        </nav>
        <div className="app-header__end">
          <LanguageSwitcher />
          {user && <p className="app-header__user">{t('nav.signedInAs', { name: user.name })}</p>}
          <Form method="post" action={paths.logout}>
            <button type="submit" className="button">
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
