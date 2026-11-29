import { useEffect } from 'react';
import { useLocation } from 'react-router';

import { canonicalUrl, type Restore, setCanonicalLink, setMetaTag } from './head';

export interface PageMeta {
  /** The whole title of the tab, as it is (useDocumentTitle adds " · InkSpace" instead). */
  title?: string;
  /** What search results and link previews show under the title. */
  description?: string;
  /** Pages that must not be in search results (errors, "not found"). */
  noindex?: boolean;
}

/**
 * What search engines read about a public page: its description, its one canonical address
 * and, for error pages, `noindex`. When the page is left, the head goes back to how it was.
 */
export function usePageMeta({ title, description, noindex = false }: PageMeta): void {
  const { pathname } = useLocation();

  useEffect(() => {
    const restore: Restore[] = [];
    if (title !== undefined) {
      document.title = title;
      restore.push(setMetaTag(document, 'property', 'og:title', title));
    }
    if (description !== undefined) {
      restore.push(setMetaTag(document, 'name', 'description', description));
      restore.push(setMetaTag(document, 'property', 'og:description', description));
    }
    const url = noindex ? null : canonicalUrl(window.location.origin, pathname);
    restore.push(setCanonicalLink(document, url));
    restore.push(setMetaTag(document, 'property', 'og:url', url));
    restore.push(setMetaTag(document, 'name', 'robots', noindex ? 'noindex' : null));
    return () => {
      for (const undo of restore.reverse()) undo();
    };
  }, [title, description, noindex, pathname]);
}
