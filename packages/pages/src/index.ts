import { parseMenuLinks } from '@ssb/blocks';
import { slugify } from '@ssb/content';
import {
  type Block,
  createBlock,
  createBlockId,
  createPage,
  type Operation,
  type Page,
} from '@ssb/schema';

/**
 * The pages of a site and the menu that joins them: the address of a new page, a new page made
 * from the home page (its menu and its footer, and a first section), and the operations that keep
 * the menu of every page listing every page. Pure: the API runs it when a page is added or taken
 * away, and the studio's mock API the same way.
 */

/** A page of the site's page list. */
export interface PageEntry {
  id: string;
  slug: string;
  title: string;
}

/** Addresses the site uses itself, which a page may not take. */
export const reservedSlugs: readonly string[] = ['blog', 'media', 'fonts', 'assets', 'api'];

/** The longest title of a page (the page format's limit). */
export const maxTitleLength = 120;

/**
 * The address of a new page from its title ("За нас" → "za-nas"), not taken by another page or
 * by the site itself: "-2", "-3"… are added when it is.
 */
export function pageSlug(title: string, taken: readonly string[]): string {
  // The posts' rule gives "post" for a title without latin or Cyrillic letters: a page is "stranitsa".
  const made = slugify(title);
  const base = made && (made !== 'post' || /post/i.test(title)) ? made : 'stranitsa';
  const used = new Set([...taken, ...reservedSlugs, '']);
  if (!used.has(base)) return base;
  for (let count = 2; ; count += 1) {
    const next = `${base}-${count}`;
    if (!used.has(next)) return next;
  }
}

/** Where a page is on the published site: "" → "/", "za-nas" → "/za-nas/". */
export function pagePath(slug: string): string {
  return slug ? `/${slug}/` : '/';
}

/** A link to a page of the site itself ("/za-nas/"), not to a place on a page or elsewhere. */
export function isPageLink(href: string): boolean {
  return /^\/(?!\/)/.test(href.trim());
}

/** The page a link of the menu leads to, if it leads to one. */
export function pageOfLink(href: string, pages: readonly PageEntry[]): PageEntry | null {
  if (!isPageLink(href)) return null;
  const path = href.trim().split(/[?#]/)[0]!.replace(/\/+$/, '');
  const slug = path.replace(/^\/+/, '');
  return pages.find((page) => page.slug === slug) ?? null;
}

/**
 * The links of a menu for these pages: one a page, in the order of the pages, then the menu's
 * other links (places on the page, other sites) that are not about one of the pages. With one
 * page left, the menu keeps only its other links (or a link to the top of the page).
 */
export function menuLinks(current: string, pages: readonly PageEntry[]): string {
  const titles = new Set(pages.map((page) => page.title.trim().toLowerCase()));
  const others = parseMenuLinks(current).filter(
    (link) =>
      !isPageLink(link.href) &&
      link.href !== '#main' &&
      !titles.has(link.label.trim().toLowerCase()),
  );
  const own =
    pages.length > 1 ? pages.map((page) => ({ label: page.title, href: pagePath(page.slug) })) : [];
  const links = [...own, ...others];
  if (links.length === 0) return `${pages[0]?.title ?? 'Начало'} | #main`;
  return links.map((link) => `${link.label} | ${link.href}`).join('\n');
}

/** The navigation blocks of a page (at its top level, where the page allows them). */
function menus(page: Page): Block[] {
  return page.root.children.filter((block) => block.type === 'navigation');
}

/**
 * The operations that make every menu of a page list these pages. A page without a menu gets one
 * at its top once the site has more than one page, so the pages are always joined.
 */
export function menuOperations(
  page: Page,
  pages: readonly PageEntry[],
  brand?: string,
): Operation[] {
  const found = menus(page);
  if (found.length === 0) {
    if (pages.length < 2) return [];
    return [
      {
        type: 'insert',
        parentId: page.root.id,
        index: 0,
        block: createBlock('navigation', {
          props: { ...(brand ? { brand } : {}), links: menuLinks('', pages) },
        }),
      },
    ];
  }
  return found.flatMap((menu) => {
    const current = typeof menu.props.links === 'string' ? menu.props.links : '';
    const links = menuLinks(current, pages);
    return links === current ? [] : [{ type: 'updateProps', id: menu.id, patch: { links } }];
  });
}

/** A copy of a block with new ids, its own and its children's. */
function copyBlock(block: Block): Block {
  const copy = JSON.parse(JSON.stringify(block)) as Block;
  return { ...copy, id: createBlockId(), children: block.children.map(copyBlock) };
}

export interface NewPage {
  id: string;
  title: string;
  slug: string;
  /** The home page, whose menu and footer the new page takes. */
  home: Page | null;
}

/**
 * A new page: the home page's menu at the top and its footer at the bottom (so the site looks
 * the same on every page), and between them a section with the page's title and a first text.
 */
export function newPage({ id, title, slug, home }: NewPage): Page {
  const top = home ? menus(home).map(copyBlock) : [];
  const bottom = home
    ? home.root.children.filter((block) => block.type === 'footer').map(copyBlock)
    : [];
  const first = createBlock('section', {
    children: [
      createBlock('heading', { props: { text: title.slice(0, 200), level: 1 } }),
      createBlock('text', { props: { text: 'Напишете текста тук.' } }),
    ],
  });
  return createPage({ id, title, slug, children: [...top, first, ...bottom] });
}

/**
 * A copy of a page under a new title and address: every block copied with new ids (its menu too,
 * which the menus' operations then bring up to date), its search texts kept.
 */
export function copyOfPage(source: Page, id: string, title: string, slug: string): Page {
  return {
    ...createPage({ id, title, slug, children: source.root.children.map(copyBlock) }),
    seo: JSON.parse(JSON.stringify(source.seo)) as Page['seo'],
  };
}

/**
 * A page with a new title: the address follows the title ("За нас" → `za-nas`), not taken by the
 * other pages; the home page keeps its address `/`.
 */
export function retitledPage(page: Page, title: string, pages: readonly PageEntry[]): Page {
  const slug =
    page.slug === ''
      ? ''
      : pageSlug(
          title,
          pages.filter((other) => other.id !== page.id).map((other) => other.slug),
        );
  return { ...page, title, slug };
}

/**
 * The pages in a new order, the page `id` moved to `index`; the home page stays first. Unchanged
 * for an unknown page or the home page.
 */
export function movedPages<T extends PageEntry>(
  pages: readonly T[],
  id: string,
  index: number,
): T[] {
  const from = pages.findIndex((page) => page.id === id);
  if (from === -1 || pages[from]!.slug === '') return [...pages];
  const rest = pages.filter((page) => page.id !== id);
  const homeFirst = rest[0]?.slug === '' ? 1 : 0;
  const to = Math.min(rest.length, Math.max(homeFirst, index));
  return [...rest.slice(0, to), pages[from]!, ...rest.slice(to)];
}

export { previewKinds, type PreviewKind, type ProjectPreview, projectPreview } from './preview.js';
