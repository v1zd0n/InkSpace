import { announce } from '@ssb/a11y';
import { data, type LoaderFunctionArgs, type ShouldRevalidateFunction } from 'react-router';

import { ApiError } from '../api/client';
import { getPage, getSite, type SiteData } from '../api/pages';
import { i18n } from '../i18n';
import { redirectIfSessionEnded } from '../projects/loaders';
import { useEditorStore } from './editorStore';
import { autosaver } from './save/autosave';

/** The page the editor opens: the one in ?page=, else the home page (empty slug), else the first. */
export function pageToOpen(site: SiteData, requested: string | null): string | undefined {
  if (requested && site.pages.some((page) => page.id === requested)) return requested;
  return (site.pages.find((page) => page.slug === '') ?? site.pages[0])?.id;
}

/**
 * Loads the site and a page (`requested`, else the home page) into the editor store, which is
 * where the editor reads them; also after the site's pages changed (a page added or deleted).
 */
export async function loadIntoEditor(projectId: string, requested: string | null): Promise<void> {
  // Changes of the page open now are saved (or kept offline) before another page replaces it.
  await autosaver.flush();
  const site = await getSite(projectId);
  const pageId = pageToOpen(site, requested);
  if (!pageId) throw data(null, { status: 404, statusText: 'The project has no pages' });

  const { page, version } = await getPage(projectId, pageId);
  useEditorStore.getState().loadPage({ projectId, site, page, version, siteVersion: site.version });
  // Changes kept on this computer last time (tab closed, connection lost) come back.
  if (await autosaver.restore(projectId, pageId)) announce(i18n.t('editor.save.restored'));
}

/** Loads the site and the page into the editor store, which is where the editor reads them. */
export async function editorLoader({ params, request }: LoaderFunctionArgs) {
  const projectId = params.projectId ?? '';
  try {
    await loadIntoEditor(projectId, new URL(request.url).searchParams.get('page'));
    return null;
  } catch (error) {
    redirectIfSessionEnded(error, request);
    if (error instanceof ApiError && error.status === 404) {
      throw data(null, { status: 404, statusText: 'Page not found' });
    }
    throw error;
  }
}

/**
 * Reload only when another project or page is opened. Revalidating after unrelated actions
 * would replace the page in the store and lose changes that are not saved yet.
 */
export const editorShouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname ||
  currentUrl.searchParams.get('page') !== nextUrl.searchParams.get('page');
