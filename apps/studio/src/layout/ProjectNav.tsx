import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { paths } from '../paths';

/** Switches between the editor, the sketch, the blog and the management tab of one project. */
export function ProjectNav({ projectId }: { projectId: string }) {
  const { t } = useTranslation();

  return (
    <nav aria-label={t('project.navLabel')} className="project-nav">
      <ul className="inline-list">
        <li>
          <NavLink to={paths.editor(projectId)} className="nav-link">
            {t('project.editor')}
          </NavLink>
        </li>
        <li>
          <NavLink to={paths.sketch(projectId)} className="nav-link">
            {t('project.sketch')}
          </NavLink>
        </li>
        <li>
          <NavLink to={paths.blog(projectId)} className="nav-link">
            {t('project.blog')}
          </NavLink>
        </li>
        <li>
          <NavLink to={paths.manage(projectId)} className="nav-link">
            {t('project.manage')}
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}
