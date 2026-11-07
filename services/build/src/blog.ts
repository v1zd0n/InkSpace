import { escapeHtml, newBlock } from '@ssb/blocks';
import { type PublishedPost, renderPostBody } from '@ssb/content';
import { type Block, createPage, type Page, type Site } from '@ssb/schema';

/** Where the blog lives on a site: the list at /blog/, each post at /blog/<slug>/. */
export const blogSlug = 'blog';

export const postPageSlug = (post: Pick<PublishedPost, 'slug'>) => `${blogSlug}/${post.slug}`;

const texts = {
  bg: {
    blog: 'Блог',
    published: 'Публикувано на',
    all: '← Всички публикации',
    categories: 'Категории',
    readMore: 'Прочетете',
  },
  en: {
    blog: 'Blog',
    published: 'Published on',
    all: '← All posts',
    categories: 'Categories',
    readMore: 'Read',
  },
} as const;

type BlogTexts = (typeof texts)[keyof typeof texts];

function textsFor(language: string): BlogTexts {
  return language.split('-')[0] === 'bg' ? texts.bg : texts.en;
}

/** The date a post went online, as people of the site's language write it (Bulgarian time). */
function dateOf(post: PublishedPost, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'Europe/Sofia' }).format(
    new Date(post.publishedAt),
  );
}

const containsType = (block: Block, type: string): boolean =>
  block.type === type || block.children.some((child) => containsType(child, type));

/**
 * The menu and the footer of the site's home page, so the blog's pages look like the rest of
 * the site: the first top-level part with a navigation and the last one with a footer.
 */
function frameOf(site: Site): { header: Block | null; footer: Block | null } {
  const home = site.pages.find((page) => page.slug === '') ?? site.pages[0];
  const parts = home?.root.children ?? [];
  const header = parts.find((part) => containsType(part, 'navigation')) ?? null;
  const footer = parts.findLast((part) => containsType(part, 'footer')) ?? null;
  return { header, footer: footer === header ? null : footer };
}

/**
 * A page of the blog: the site's menu, a section with the title (the page's only h1) and a text
 * block whose paragraph is replaced by `html` after rendering, then the site's footer. The text
 * block gives the HTML the site's own type and spacing.
 */
export interface BlogPage {
  page: Page;
  /** The text of the placeholder paragraph to replace with `html`. */
  placeholder: string;
  html: string;
}

function blogPage(
  site: Site,
  id: string,
  slug: string,
  title: string,
  html: string,
  seo: Page['seo'],
): BlogPage {
  const { header, footer } = frameOf(site);
  const placeholder = `ssb-blog-${id}`;
  const section = newBlock('section', {
    id: `${id}-section`,
    children: [
      newBlock('heading', { id: `${id}-title`, props: { text: title.slice(0, 200), level: 1 } }),
      newBlock('text', { id: `${id}-text`, props: { text: placeholder } }),
    ],
  });
  const children = [header, section, footer].filter((block): block is Block => block !== null);
  return { page: createPage({ id, slug, title, seo, children }), placeholder, html };
}

/** The page of one post, with its date, categories and text. */
export function postPage(site: Site, post: PublishedPost): BlogPage {
  const language = site.settings.language;
  const t = textsFor(language);
  const categories = post.categories.length
    ? ` · <span class="ssb-post-categories"><span class="ssb-visually-hidden">${t.categories}: </span>${post.categories.map(escapeHtml).join(', ')}</span>`
    : '';
  const html = [
    `<p class="ssb-post-meta">${t.published} <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(dateOf(post, language))}</time>${categories}</p>`,
    renderPostBody(post.body),
    `<p class="ssb-post-back"><a href="/${blogSlug}/">${t.all}</a></p>`,
  ].join('\n');
  const image = post.body.content
    ?.map((node) => (node.type === 'image' ? node.attrs?.src : undefined))
    .find((src): src is string => typeof src === 'string');
  return blogPage(site, `post-${post.slug}`, postPageSlug(post), post.title, html, {
    ...(post.excerpt && { description: post.excerpt.slice(0, 160) }),
    ...(image && { image }),
  });
}

/** The blog's list: every published post, the newest first, with its date and excerpt. */
export function blogIndexPage(site: Site, posts: readonly PublishedPost[]): BlogPage {
  const language = site.settings.language;
  const t = textsFor(language);
  const items = newestFirst(posts).map(
    (post) =>
      `<li class="ssb-post-item"><h2><a href="/${postPageSlug(post)}/">${escapeHtml(post.title)}</a></h2>` +
      `<p class="ssb-post-meta"><time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(dateOf(post, language))}</time></p>` +
      (post.excerpt ? `<p>${escapeHtml(post.excerpt)}</p>` : '') +
      '</li>',
  );
  const html = `<ul class="ssb-post-list">\n${items.join('\n')}\n</ul>`;
  return blogPage(site, 'blog', blogSlug, t.blog, html, {});
}

export function newestFirst(posts: readonly PublishedPost[]): PublishedPost[] {
  return [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/** Puts the blog's HTML in place of its placeholder paragraph. */
export function fillBlogPage(html: string, blog: BlogPage): string {
  const placeholder = `<p>${blog.placeholder}</p>`;
  if (!html.includes(placeholder))
    throw new Error(`The blog page ${blog.page.id} has no place for its text`);
  return html.replace(placeholder, () => blog.html);
}

/** The look of the blog's own HTML: pictures fit, quotes stand out, the list has room. */
export const blogCss = [
  '.ssb-post-list { list-style: none; padding: 0; margin: 0; }',
  '.ssb-post-item + .ssb-post-item { margin-top: 2rem; }',
  '.ssb-post-item h2 { margin-bottom: 0.25rem; }',
  '.ssb-post-meta { opacity: 0.85; }',
  '.t-text img { max-width: 100%; height: auto; display: block; margin: 1rem 0; }',
  '.t-text blockquote { margin: 1rem 0; padding-left: 1rem; border-left: 4px solid currentColor; }',
  '.ssb-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }',
].join('\n');
