import { Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, type RouteObject } from 'react-router';

import { listModules } from '../api/manage';
import { PageHeading } from '../components/PageHeading';
import { LoadingSketch } from '../layout/LoadingSketch';
import { ProjectNav } from '../layout/ProjectNav';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';
import { managePanels, visiblePanels } from './panels';
import { useEnabledModules } from './panels/useEnabledModules';

/**
 * Frame of the Management tab (A17): the project's heading and tabs, a menu of the panels
 * (built-in ones and those of the feature modules that are on) and the open panel.
 */
export function ManageLayout() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const enabled = useEnabledModules((state) => state.byProject[project.id]);
  const setEnabled = useEnabledModules((state) => state.set);

  useEffect(() => {
    let current = true;
    listModules(project.id).then(
      (items) => {
        if (current)
          setEnabled(
            project.id,
            items.filter((item) => item.enabled).map((item) => item.id),
          );
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [project.id, setEnabled]);

  const panels = useMemo(() => visiblePanels(new Set(enabled ?? [])), [enabled]);

  return (
    <div className="manage">
      <div className="page-header">
        <PageHeading>{t('manage.title', { name: project.name })}</PageHeading>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="manage-layout">
        <nav aria-label={t('manage.menu')} className="manage-menu">
          <ul>
            {panels.map((panel) => {
              const Icon = panel.icon;
              return (
                <li key={panel.id}>
                  <NavLink
                    to={
                      panel.id === 'overview'
                        ? paths.manage(project.id)
                        : paths.managePanel(project.id, panel.id)
                    }
                    end
                    className="manage-menu__link"
                  >
                    <Icon className="icon" aria-hidden="true" />
                    {panel.title()}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="manage-content">
          <Suspense fallback={<LoadingSketch />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

/** The routes of the panels in the slot: the overview at the tab itself, the others by id. */
export function manageRoutes(): RouteObject[] {
  return managePanels().map((panel) =>
    panel.id === 'overview'
      ? { index: true, Component: panel.Component }
      : { path: panel.id, Component: panel.Component },
  );
}
