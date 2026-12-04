/**
 * "Проверка на публикувания сайт": what a visitor of the built site would run into, read from
 * the files themselves (after buildSite), not from the pages' model. The pages' HTML is our own
 * (attributes always in double quotes), so a few regular expressions read it; no parser.
 */

export type CheckKind =
  | 'missingFile'
  | 'missingAnchor'
  | 'noH1'
  | 'manyH1'
  | 'noTitle'
  | 'duplicateTitle'
  | 'imageNoAlt'
  | 'heavyPage'
  | 'heavyImage';

export interface CheckProblem {
  kind: CheckKind;
  /** `must`: visitors will have trouble; `should`: worth doing. */
  level: 'must' | 'should';
  /** The page (an HTML file of the site, `za-nas/index.html`) where it is. */
  path: string;
  /** The link or picture it is about, the title shared, or the size in bytes. */
  detail?: string;
}

/** A link or embed to another site, to be tried by whoever can reach the internet. */
export interface ExternalLink {
  url: string;
  /** The first page it is on. */
  path: string;
}

export interface SiteCheck {
  /** How many pages (HTML files) the site has. */
  pages: number;
  /** All its files together, in bytes. */
  bytes: number;
  problems: CheckProblem[];
  external: ExternalLink[];
}

export interface CheckOptions {
  /** The address of the site online: links to it count as links inside the site. */
  siteUrl?: string;
  /** A page with its pictures, fonts and styles above this is heavy (default 1.5 MB). */
  pageLimit?: number;
  /** A picture above this is heavy (default 400 KB). */
  imageLimit?: number;
}

const levels: Record<CheckKind, 'must' | 'should'> = {
  missingFile: 'must',
  missingAnchor: 'must',
  imageNoAlt: 'must',
  noTitle: 'must',
  noH1: 'should',
  manyH1: 'should',
  duplicateTitle: 'should',
  heavyPage: 'should',
  heavyImage: 'should',
};

const encoder = new TextEncoder();
const sizeOf = (content: string | Uint8Array) =>
  typeof content === 'string' ? encoder.encode(content).length : content.length;

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function attributes(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) {
    found.set((match[1] as string).toLowerCase(), decodeEntities(match[2] as string));
  }
  // An attribute without a value (`<img alt>`) is there too; words inside values are not.
  const names = tag.replace(/"[^"]*"/g, '""');
  for (const match of names.matchAll(/(?:^|\s)([\w:-]+)(?=\s|\/|$)/g)) {
    const name = (match[1] as string).toLowerCase();
    if (!found.has(name)) found.set(name, '');
  }
  return found;
}

/** What one page refers to and holds, read from its HTML. */
export interface PageRefs {
  /** Where its links (`<a href>`) lead. */
  links: string[];
  /** What it loads: pictures, videos, scripts, styles, icons, fonts of its styles. */
  sources: string[];
  /** The ids on it, for links to a place on the page. */
  ids: Set<string>;
  title: string | null;
  h1: number;
  /** The `src` of every picture without an `alt` attribute at all. */
  imagesWithoutAlt: string[];
}

/** Reads what a page links to, loads and holds. */
export function extractRefs(html: string): PageRefs {
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(
    (match) => match[1] as string,
  );
  // What scripts and styles hold is not markup.
  const markup = html
    .replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>')
    .replace(/(<style\b[^>]*>)[\s\S]*?<\/style>/gi, '$1</style>');

  const refs: PageRefs = {
    links: [],
    sources: [],
    ids: new Set(),
    title: null,
    h1: (markup.match(/<h1\b/gi) ?? []).length,
    imagesWithoutAlt: [],
  };
  const title = /<title>([\s\S]*?)<\/title>/i.exec(markup);
  if (title) refs.title = decodeEntities((title[1] as string).trim());

  for (const match of markup.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
    const name = (match[1] as string).toLowerCase();
    const attrs = attributes(match[2] as string);
    const id = attrs.get('id');
    if (id) refs.ids.add(id);
    const anchorName = attrs.get('name');
    if (name === 'a' && anchorName) refs.ids.add(anchorName);
    const href = attrs.get('href');
    if (href !== undefined) {
      if (name === 'a' || name === 'area') refs.links.push(href);
      else if (name === 'link') {
        const rel = attrs.get('rel') ?? '';
        // Hints for the browser (preconnect, canonical, alternate…) are not loaded files.
        if (/\b(stylesheet|icon|apple-touch-icon|manifest)\b/i.test(rel)) refs.sources.push(href);
      }
    }
    for (const attr of ['src', 'poster']) {
      const value = attrs.get(attr);
      if (value) refs.sources.push(value);
    }
    const srcset = attrs.get('srcset');
    if (srcset) {
      for (const candidate of srcset.split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        if (url) refs.sources.push(url);
      }
    }
    const style = attrs.get('style');
    if (style) styles.push(style);
    if (name === 'img' && !attrs.has('alt')) refs.imagesWithoutAlt.push(attrs.get('src') ?? '');
  }
  for (const css of styles) {
    for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")]+))\s*\)/g)) {
      const address = match[1] ?? match[2] ?? match[3] ?? '';
      // A drawing inside the CSS is not a file, nor are the parts of it that it refers to.
      if (!address.startsWith('data:')) refs.sources.push(address);
    }
  }
  return refs;
}

/** Where a reference of a page leads. */
export type Resolved =
  | { kind: 'skip' }
  | { kind: 'external'; url: string }
  | { kind: 'internal'; file: string; exists: boolean; fragment: string };

const skipped = /^(mailto:|tel:|sms:|javascript:|data:|blob:|about:)/i;

/**
 * Where a link or source of the page at `from` (`za-nas/index.html`) leads: another site, a
 * file of this one (`/za-nas/`, `../media/a.jpg`, `kontakti` → `kontakti/index.html`), or
 * nothing to check (e-mail, phone, data).
 */
export function resolveRef(
  ref: string,
  from: string,
  files: ReadonlyMap<string, unknown>,
  siteUrl?: string,
): Resolved {
  const value = ref.trim();
  if (value === '' || skipped.test(value)) return { kind: 'skip' };
  const base = new URL(`https://site.invalid/${from}`);
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return { kind: 'internal', file: value, exists: false, fragment: '' };
  }
  const own = siteUrl ? new URL(siteUrl) : null;
  const inside = url.host === base.host || (own !== null && url.host === own.host);
  if (!inside) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'skip' };
    url.hash = '';
    return { kind: 'external', url: url.href };
  }
  let path: string;
  try {
    path = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  } catch {
    path = url.pathname.replace(/^\/+/, '');
  }
  const fragment = url.hash.replace(/^#/, '');
  const candidates =
    path === '' || path.endsWith('/') ? [`${path}index.html`] : [path, `${path}/index.html`];
  const file = candidates.find((candidate) => files.has(candidate));
  return file
    ? { kind: 'internal', file, exists: true, fragment }
    : { kind: 'internal', file: candidates[0] as string, exists: false, fragment };
}

/** A link to these places goes to the top of a page even without such an id. */
const topOfPage = new Set(['', 'top']);

/**
 * Checks the files of a built site (`buildSite(...).files`): links and pictures that lead to
 * no file, links to a place on a page that is not there, pages without a title or with no (or
 * more than one) main heading, titles that two pages share, pictures without a description,
 * and pages and pictures that are heavy to load. Links to other sites are only listed
 * (`external`): trying them needs the internet.
 */
export function checkBuiltSite(
  files: ReadonlyMap<string, string | Uint8Array>,
  { siteUrl, pageLimit = 1_500_000, imageLimit = 400_000 }: CheckOptions = {},
): SiteCheck {
  const problems: CheckProblem[] = [];
  const seen = new Set<string>();
  const add = (kind: CheckKind, path: string, detail?: string) => {
    const key = `${kind}\n${path}\n${detail ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    problems.push({ kind, level: levels[kind], path, ...(detail !== undefined && { detail }) });
  };

  const pages = [...files.keys()].filter((path) => path.endsWith('.html')).sort();
  const refsOf = new Map<string, PageRefs>();
  for (const path of pages) refsOf.set(path, extractRefs(String(files.get(path))));

  const external = new Map<string, string>();
  const heavyImages = new Set<string>();
  const titles = new Map<string, string[]>();

  for (const path of pages) {
    const refs = refsOf.get(path) as PageRefs;
    if (!refs.title) add('noTitle', path);
    else titles.set(refs.title, [...(titles.get(refs.title) ?? []), path]);
    if (refs.h1 === 0) add('noH1', path);
    if (refs.h1 > 1) add('manyH1', path, String(refs.h1));
    for (const src of refs.imagesWithoutAlt) add('imageNoAlt', path, src);

    for (const href of refs.links) {
      const where = resolveRef(href, path, files, siteUrl);
      if (where.kind === 'skip') continue;
      if (where.kind === 'external') {
        if (!external.has(where.url)) external.set(where.url, path);
        continue;
      }
      if (!where.exists) {
        add('missingFile', path, href);
        continue;
      }
      const target = refsOf.get(where.file);
      if (target && !topOfPage.has(where.fragment) && !target.ids.has(where.fragment)) {
        add('missingAnchor', path, href);
      }
    }

    let weight = sizeOf(files.get(path) as string | Uint8Array);
    const loaded = new Set<string>();
    for (const src of refs.sources) {
      const where = resolveRef(src, path, files, siteUrl);
      if (where.kind === 'skip') continue;
      if (where.kind === 'external') {
        if (!external.has(where.url)) external.set(where.url, path);
        continue;
      }
      if (!where.exists) {
        add('missingFile', path, src);
        continue;
      }
      if (loaded.has(where.file)) continue;
      loaded.add(where.file);
      const size = sizeOf(files.get(where.file) as string | Uint8Array);
      weight += size;
      if (where.file.startsWith('media/') && size > imageLimit && !heavyImages.has(where.file)) {
        heavyImages.add(where.file);
        add('heavyImage', path, `/${where.file}`);
      }
    }
    if (weight > pageLimit) add('heavyPage', path, String(weight));
  }

  for (const [title, paths] of titles) {
    if (paths.length < 2) continue;
    for (const path of paths) add('duplicateTitle', path, title);
  }

  let bytes = 0;
  for (const content of files.values()) bytes += sizeOf(content);
  return {
    pages: pages.length,
    bytes,
    problems,
    external: [...external].map(([url, path]) => ({ url, path })),
  };
}
