import type { Project } from '../api/client';
import { type KeyValueStorage, readStorage, writeStorage } from '../utils/storage';
import { matchesWords } from '../utils/wordSearch';

/** Which projects "Моите проекти" shows. Archived ones only under "Архив". */
export const projectShows = ['all', 'favourites', 'published', 'unpublished', 'archive'] as const;
export type ProjectShow = (typeof projectShows)[number];

/** How "Моите проекти" orders them. */
export const projectOrders = ['changed', 'name', 'published'] as const;
export type ProjectOrder = (typeof projectOrders)[number];

export interface ProjectListChoice {
  show: ProjectShow;
  order: ProjectOrder;
}

export const defaultListChoice: ProjectListChoice = { show: 'all', order: 'changed' };

function shown(project: Project, show: ProjectShow): boolean {
  if (show === 'archive') return project.archived;
  if (project.archived) return false;
  if (show === 'favourites') return project.favourite;
  if (show === 'published') return project.publishedAt !== null;
  if (show === 'unpublished') return project.publishedAt === null;
  return true;
}

/** The projects to show for a choice and the words of a search (in their names). */
export function filterProjects(
  projects: readonly Project[],
  show: ProjectShow,
  query: string,
): Project[] {
  return projects.filter((project) => shown(project, show) && matchesWords(query, project.name));
}

const newestFirst = (a: string | null, b: string | null) => (b ?? '').localeCompare(a ?? '');

/**
 * The projects in an order: the last changed first, by name (Bulgarian alphabet), or the
 * published first (the last published first, then the others by their last change). Favourites
 * always come before the rest.
 */
export function sortProjects(projects: readonly Project[], order: ProjectOrder): Project[] {
  const compare = (a: Project, b: Project): number => {
    if (order === 'name') return a.name.localeCompare(b.name, 'bg', { sensitivity: 'base' });
    if (order === 'published') {
      const published = newestFirst(a.publishedAt, b.publishedAt);
      if (published !== 0) return published;
    }
    return newestFirst(a.updatedAt, b.updatedAt);
  };
  return [...projects].sort((a, b) => Number(b.favourite) - Number(a.favourite) || compare(a, b));
}

const storageKey = 'ssb.projectList';

/** The viewer's last choice of what to show and in which order; the default if none. */
export function readListChoice(storage: KeyValueStorage | null): ProjectListChoice {
  try {
    const saved = JSON.parse(readStorage(storage, storageKey) ?? '{}') as Partial<
      Record<keyof ProjectListChoice, unknown>
    >;
    return {
      show: projectShows.find((show) => show === saved.show) ?? defaultListChoice.show,
      order: projectOrders.find((order) => order === saved.order) ?? defaultListChoice.order,
    };
  } catch {
    return defaultListChoice;
  }
}

export function saveListChoice(storage: KeyValueStorage | null, choice: ProjectListChoice): void {
  writeStorage(storage, storageKey, JSON.stringify(choice));
}
