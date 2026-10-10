import { useTranslation } from 'react-i18next';
import { Link, useLoaderData } from 'react-router';

import type { Project } from '../api/client';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { formatDate } from '../utils/formatDate';
import type { projectsLoader } from './loaders';

function ProjectCard({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();

  return (
    <li className="project-card">
      <h2 className="project-card__name">{project.name}</h2>
      <p className="project-card__meta">
        {t('projects.updatedAt', { date: formatDate(project.updatedAt, i18n.language) })}
      </p>
      <p className="project-card__meta">
        {project.publishedAt ? t('projects.published') : t('projects.notPublished')}
      </p>
      <p className="project-card__actions">
        {/* Visible text stays short; the accessible name adds the project, so links differ. */}
        <Link
          to={paths.editor(project.id)}
          aria-label={t('projects.editLabel', { name: project.name })}
          className="button button--primary"
        >
          {t('projects.edit')}
        </Link>
        <Link
          to={paths.manage(project.id)}
          aria-label={t('projects.manageLabel', { name: project.name })}
          className="button"
        >
          {t('projects.manage')}
        </Link>
      </p>
    </li>
  );
}

export function ProjectsPage() {
  const { t } = useTranslation();
  const { projects } = useLoaderData<typeof projectsLoader>();
  useDocumentTitle(t('projects.title'));

  return (
    <div className="projects-page">
      <div className="page-header">
        <PageHeading>{t('projects.title')}</PageHeading>
        <Link to={paths.newSite} className="button button--primary">
          {t('projects.newSite')}
        </Link>
      </div>
      {projects.length === 0 ? (
        <p className="empty-state">
          {t('projects.empty')} <Link to={paths.newSite}>{t('projects.createFirst')}</Link>
        </p>
      ) : (
        <ul className="project-list">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      )}
    </div>
  );
}
