import { data, type LoaderFunctionArgs, type ShouldRevalidateFunction } from 'react-router';

import { ApiError } from '../api/client';
import { getPage, getSite, type SiteData } from '../api/pages';
import { redirectIfSessionEnded } from '../projects/loaders';
import { useEditorStore } from './editorStore';

/** The page the editor opens: the one in ?page=, else the home page (empty slug), else the first. */
export function pageToOpen(site: SiteData, requested: string | null): string | undefined {
  if (requested && site.pages.some((page) => page.id === requested)) return requested;
  return (site.pages.find((page) => page.slug === '') ?? site.pages[0])?.id;
}

/** Loads the site and the page into the editor store, which is where the editor reads them. */
export async function editorLoader({ params, request }: LoaderFunctionArgs) {
  const projectId = params.projectId ?? '';
  try {
    const site = await getSite(projectId);
    const pageId = pageToOpen(site, new URL(request.url).searchParams.get('page'));
    if (!pageId) throw data(null, { status: 404, statusText: 'The project has no pages' });

    const { page, version } = await getPage(projectId, pageId);
    useEditorStore.getState().loadPage({ projectId, site, page, version });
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
