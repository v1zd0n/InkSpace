import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { ProjectNav } from '../layout/ProjectNav';
import { useProjectData } from '../projects/loaders';

/** Frame of the management tab. A17 adds the panels (forms, publishing, SEO, domain, …). */
export function ManageLayout() {
  const { t } = useTranslation();
  const { project } = useProjectData();

  return (
    <div className="manage">
      <div className="page-header">
        <PageHeading>{t('manage.title', { name: project.name })}</PageHeading>
      </div>
      <ProjectNav projectId={project.id} />
      <Outlet />
    </div>
  );
}

export function ManageOverviewPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const headingId = useId();
  useDocumentTitle(t('manage.documentTitle', { name: project.name }));

  return (
    <section aria-labelledby={headingId} className="manage__section enter">
      <h2 id={headingId}>{t('manage.overview')}</h2>
      <p>{t('manage.overviewIntro')}</p>
    </section>
  );
}
