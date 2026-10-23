import { Link, Outlet } from 'react-router';

import { Logo } from '../components/Logo';
import { mainContentId } from '../components/SkipLink';
import { paths } from '../paths';
import { DeskMenu } from './DeskMenu';

/**
 * Layout for logged-in pages outside the editor: projects, the wizard, the sketch, the blog and
 * management. Like the public pages they lie on the desk: the name on a paper label in one corner
 * (back to the projects), the menu – a pad of sticky notes – in the other, and the page on a
 * sheet of paper.
 */
export function AppLayout() {
  return (
    <div className="app-layout">
      <header className="desk-header">
        <Link to={paths.projects} className="desk-brand">
          <Logo />
        </Link>
        <DeskMenu />
      </header>
      <main id={mainContentId} tabIndex={-1} className="app-layout__main">
        <Outlet />
      </main>
    </div>
  );
}
