/**
 * Small changes to the head of the page for one route (description, canonical address, robots),
 * each with a function that puts the head back as it was when the route is left.
 */

export type Restore = () => void;

/**
 * Sets `<meta name|property="key" content="…">`, or removes it for null. The returned function
 * gives the tag its old content back, or removes it if it was not there before.
 */
export function setMetaTag(
  doc: Document,
  attribute: 'name' | 'property',
  key: string,
  content: string | null,
): Restore {
  const selector = `meta[${attribute}="${key}"]`;
  const before = doc.head.querySelector(selector)?.getAttribute('content') ?? null;
  const apply = (value: string | null) => {
    const now = doc.head.querySelector(selector);
    if (value === null) {
      now?.remove();
    } else if (now) {
      now.setAttribute('content', value);
    } else {
      const tag = doc.createElement('meta');
      tag.setAttribute(attribute, key);
      tag.setAttribute('content', value);
      doc.head.append(tag);
    }
  };
  apply(content);
  return () => apply(before);
}

/** Sets `<link rel="canonical">`, or removes it for null; the returned function undoes it. */
export function setCanonicalLink(doc: Document, href: string | null): Restore {
  const before = doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;
  const apply = (value: string | null) => {
    const now = doc.head.querySelector('link[rel="canonical"]');
    if (value === null) {
      now?.remove();
    } else if (now) {
      now.setAttribute('href', value);
    } else {
      const link = doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute('href', value);
      doc.head.append(link);
    }
  };
  apply(href);
  return () => apply(before);
}

/**
 * The one address of a page for search engines: the origin and the path, without the query, the
 * fragment or a trailing slash (except for the start page), so /help/ and /help?q=x are /help.
 */
export function canonicalUrl(origin: string, pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return `${origin}${path || '/'}`;
}
