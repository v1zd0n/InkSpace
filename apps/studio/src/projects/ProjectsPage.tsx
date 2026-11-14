import { announce } from '@ssb/a11y';
import { Archive, ArchiveRestore, Pencil, Plus, Search, Settings2, Star } from 'lucide-react';
import { type CSSProperties, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLoaderData, useRevalidator } from 'react-router';

import type { Project } from '../api/client';
import { markProject } from '../api/projects';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { useSettledAnnouncer } from '../editor/useSettledAnnouncer';
import { WhatsNewCard } from '../help/WhatsNewCard';
import { paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';
import { formatDate } from '../utils/formatDate';
import { safeLocalStorage } from '../utils/storage';
import type { projectsLoader } from './loaders';
import {
  filterProjects,
  type ProjectListChoice,
  type ProjectOrder,
  projectOrders,
  type ProjectShow,
  projectShows,
  readListChoice,
  saveListChoice,
  sortProjects,
} from './projectFilters';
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

/**
 * A small drawing of the site's home page, in the colours of its theme, part by part (menu,
 * banner, text, columns, pictures, form, footer). Decoration: the card's text says everything.
 */
function ProjectThumbnail({ project }: { project: Project }) {
  const { colours, blocks } = project.preview;
  return (
    <div
      className="project-thumb"
      style={{ '--hue': projectHue(project.id) } as CSSProperties}
      aria-hidden="true"
    >
      <div
        className="project-thumb__page"
        style={
          {
            '--site-background': colours.background,
            '--site-text': colours.text,
            '--site-primary': colours.primary,
          } as CSSProperties
        }
      >
        {blocks.length > 0 ? (
          blocks.map((kind, index) => (
            <div key={index} className={`site-part site-part--${kind}`}>
              <span />
              <span />
              <span />
            </div>
          ))
        ) : (
          <>
            <div className="site-part site-part--hero">
              <span />
              <span />
              <span />
            </div>
            <div className="site-part site-part--text">
              <span />
              <span />
              <span />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ProjectCard({
  project,
  index,
  onMark,
}: {
  project: Project;
  index: number;
  onMark: (project: Project, marks: { favourite?: boolean; archived?: boolean }) => void;
}) {
  const { t, i18n } = useTranslation();

  return (
    <li className="project-card" style={{ '--i': index } as CSSProperties}>
      <ProjectThumbnail project={project} />
      <button
        type="button"
        className="project-card__favourite"
        aria-pressed={project.favourite}
        aria-label={t('projects.favouriteLabel', { name: project.name })}
        title={t('projects.favourite')}
        onClick={() => onMark(project, { favourite: !project.favourite })}
      >
        <Star className="icon" aria-hidden="true" />
      </button>
      <div className="project-card__body">
        <h2 className="project-card__name">{project.name}</h2>
        <p className="project-card__meta">
          <span className={project.publishedAt ? 'badge badge--success' : 'badge'}>
            {project.publishedAt ? t('projects.published') : t('projects.notPublished')}
          </span>
          {project.archived && <span className="badge">{t('projects.archivedBadge')}</span>}
          <span>{t('projects.pages', { count: project.pageCount })}</span>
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
          <button
            type="button"
            className="button button--small button--ghost"
            aria-label={t(project.archived ? 'projects.unarchiveLabel' : 'projects.archiveLabel', {
              name: project.name,
            })}
            onClick={() => onMark(project, { archived: !project.archived })}
          >
            {project.archived ? (
              <ArchiveRestore className="icon" aria-hidden="true" />
            ) : (
              <Archive className="icon" aria-hidden="true" />
            )}
            {t(project.archived ? 'projects.unarchive' : 'projects.archive')}
          </button>
        </p>
      </div>
    </li>
  );
}

/** The search, the order and which projects to show, above the list. */
function ProjectFilters({
  query,
  choice,
  onQuery,
  onChoice,
}: {
  query: string;
  choice: ProjectListChoice;
  onQuery: (query: string) => void;
  onChoice: (choice: ProjectListChoice) => void;
}) {
  const { t } = useTranslation();
  const searchId = useId();
  const orderId = useId();
  const showName = useId();

  return (
    <div className="project-filters enter">
      <form role="search" className="project-filters__search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={searchId} className="field__label">
          {t('projects.filters.search')}
        </label>
        <div className="project-filters__field">
          <Search className="icon" aria-hidden="true" />
          <input
            id={searchId}
            type="search"
            className="field__input"
            value={query}
            autoComplete="off"
            onChange={(event) => onQuery(event.target.value)}
          />
        </div>
      </form>
      <div className="project-filters__order">
        <label htmlFor={orderId} className="field__label">
          {t('projects.filters.order')}
        </label>
        <select
          id={orderId}
          className="field__input"
          value={choice.order}
          onChange={(event) => onChoice({ ...choice, order: event.target.value as ProjectOrder })}
        >
          {projectOrders.map((order) => (
            <option key={order} value={order}>
              {t(`projects.filters.orders.${order}`)}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="project-filters__show">
        <legend className="field__label">{t('projects.filters.show')}</legend>
        <div className="project-filters__chips">
          {projectShows.map((show) => (
            <label key={show} className="project-filters__chip">
              <input
                type="radio"
                name={showName}
                value={show}
                checked={choice.show === show}
                onChange={() => onChoice({ ...choice, show: show as ProjectShow })}
              />
              <span>{t(`projects.filters.shows.${show}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function ProjectsPage() {
  const { t } = useTranslation();
  const { projects } = useLoaderData<typeof projectsLoader>();
  const user = useSessionStore((state) => state.user);
  const revalidator = useRevalidator();
  useDocumentTitle(t('projects.title'));
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(() => readListChoice(safeLocalStorage()));
  const [problem, setProblem] = useState<string | null>(null);
  const say = useSettledAnnouncer();

  const shownOf = (nextQuery: string, nextChoice: ProjectListChoice) =>
    sortProjects(filterProjects(projects, nextChoice.show, nextQuery), nextChoice.order);
  const shown = shownOf(query, choice);

  // How many projects are shown is said once typing or choosing stops.
  const sayCount = (nextQuery: string, nextChoice: ProjectListChoice) => {
    const count = shownOf(nextQuery, nextChoice).length;
    say(count > 0 ? t('projects.filters.found', { count }) : t('projects.filters.none'));
  };
  const changeQuery = (value: string) => {
    setQuery(value);
    sayCount(value, choice);
  };
  const changeChoice = (next: ProjectListChoice) => {
    setChoice(next);
    saveListChoice(safeLocalStorage(), next);
    sayCount(query, next);
  };
  const clear = () => {
    const next = { ...choice, show: 'all' as const };
    setQuery('');
    changeChoice(next);
  };

  const mark = async (project: Project, marks: { favourite?: boolean; archived?: boolean }) => {
    setProblem(null);
    try {
      await markProject(project.id, marks);
      const message =
        marks.favourite !== undefined
          ? t(marks.favourite ? 'projects.favourited' : 'projects.unfavourited', {
              name: project.name,
            })
          : t(marks.archived ? 'projects.archived' : 'projects.unarchived', {
              name: project.name,
            });
      announce(message);
      await revalidator.revalidate();
    } catch {
      setProblem(t('projects.markFailed'));
    }
  };

  const filtering = query.trim() !== '' || choice.show !== 'all';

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
        <>
          <ProjectFilters
            query={query}
            choice={choice}
            onQuery={changeQuery}
            onChoice={changeChoice}
          />
          {problem && (
            <p className="field__error" role="alert">
              {problem}
            </p>
          )}
          {shown.length === 0 ? (
            <div className="empty-projects">
              <p className="empty-state">
                {choice.show === 'archive' && query.trim() === ''
                  ? t('projects.filters.emptyArchive')
                  : t('projects.filters.nothing')}
              </p>
              <button type="button" className="button" onClick={clear}>
                {t('projects.filters.clear')}
              </button>
            </div>
          ) : (
            <ul className="project-list enter-stagger" aria-label={t('projects.listLabel')}>
              {shown.map((project, index) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  index={index}
                  onMark={(item, marks) => void mark(item, marks)}
                />
              ))}
              {!filtering && (
                <li style={{ '--i': shown.length } as CSSProperties}>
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
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
