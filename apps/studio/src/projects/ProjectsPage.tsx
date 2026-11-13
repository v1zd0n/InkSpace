import { Pencil, Plus, Settings2 } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLoaderData } from 'react-router';

import type { Project } from '../api/client';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { WhatsNewCard } from '../help/WhatsNewCard';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { formatDate } from '../utils/formatDate';
import type { projectsLoader } from './loaders';
import { DuplicateProjectButton } from '../workspace/DuplicateProjectButton';

/**
 * A colour of its own for each project, from its id, for the little picture of its site: a hue
 * between the brand's red (0) and gold (45), so every card stays in the warm palette.
 */
export function projectHue(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return hash % 46;
}

/** A small drawing of a site page (decoration: the card's text says everything). */
function ProjectThumbnail({ id }: { id: string }) {
  return (
    <div
      className="project-thumb"
      style={{ '--hue': projectHue(id) } as CSSProperties}
      aria-hidden="true"
    >
      <div className="project-thumb__page">
        <div className="project-thumb__bar">
          <span />
          <span />
          <span />
        </div>
        <div className="project-thumb__title" />
        <div className="project-thumb__line" />
        <div className="project-thumb__line" />
        <div className="project-thumb__row">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

function ProjectCard({ project, index }: { project: Project; index: number }) {
  const { t, i18n } = useTranslation();

  return (
    <li className="project-card" style={{ '--i': index } as CSSProperties}>
      <ProjectThumbnail id={project.id} />
      <div className="project-card__body">
        <h2 className="project-card__name">{project.name}</h2>
        <p className="project-card__meta">
          <span className={project.publishedAt ? 'badge badge--success' : 'badge'}>
            {project.publishedAt ? t('projects.published') : t('projects.notPublished')}
          </span>
          <span>
            {t('projects.updatedAt', { date: formatDate(project.updatedAt, i18n.language) })}
          </span>
        </p>
        <p className="project-card__actions">
          {/* Visible text stays short; the accessible name adds the project, so links differ. */}
          <Link
            to={paths.editor(project.id)}
            aria-label={t('projects.editLabel', { name: project.name })}
            className="button button--primary button--small"
          >
            <Pencil className="icon" aria-hidden="true" />
            {t('projects.edit')}
          </Link>
          <Link
            to={paths.manage(project.id)}
            aria-label={t('projects.manageLabel', { name: project.name })}
            className="button button--small"
          >
            <Settings2 className="icon" aria-hidden="true" />
            {t('projects.manage')}
          </Link>
          {project.role !== 'viewer' && (
            <DuplicateProjectButton projectId={project.id} name={project.name} />
          )}
        </p>
      </div>
    </li>
  );
}

export function ProjectsPage() {
  const { t } = useTranslation();
  const { projects } = useLoaderData<typeof projectsLoader>();
  const user = useSessionStore((state) => state.user);
  useDocumentTitle(t('projects.title'));

  return (
    <div className="projects-page">
      <div className="page-header enter">
        <div className="page-header__text">
          {user && <p className="eyebrow">{t('projects.greeting', { name: user.name })}</p>}
          <PageHeading>{t('projects.title')}</PageHeading>
          <p className="page-header__lead">{t('projects.lead')}</p>
        </div>
        <Link to={paths.newSite} className="button button--primary button--large">
          <Plus className="icon" aria-hidden="true" />
          {t('projects.newSite')}
        </Link>
      </div>
      <WhatsNewCard />
      {projects.length === 0 ? (
        <div className="empty-projects enter">
          <p className="empty-state">{t('projects.empty')}</p>
          <Link to={paths.newSite} className="button button--primary">
            <Plus className="icon" aria-hidden="true" />
            {t('projects.createFirst')}
          </Link>
        </div>
      ) : (
        <ul className="project-list enter-stagger">
          {projects.map((project, index) => (
            <ProjectCard key={project.id} project={project} index={index} />
          ))}
          <li style={{ '--i': projects.length } as CSSProperties}>
            <Link to={paths.newSite} className="project-card project-card--new">
              <span>
                <span className="project-card__plus" aria-hidden="true">
                  <Plus className="icon" />
                </span>
                <span className="project-card__new-title">{t('projects.newCardTitle')}</span>
                <span className="project-card__new-text">{t('projects.newCardText')}</span>
              </span>
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
