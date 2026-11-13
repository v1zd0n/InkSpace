import { escapeHtml, newBlock, safeUrl } from '@ssb/blocks';
import { type Block, createPage, type Page, type Site } from '@ssb/schema';

/** The full address of a page: the site address plus its folder ("/" for the home page). */
export function pageUrl(siteUrl: string, slug: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/${slug ? `${slug}/` : ''}`;
}

/** The title a page shows; the same rule as renderDocument of @ssb/blocks. */
export function pageTitle(page: Page, site: Site): string {
  return page.seo.title?.trim() || `${page.title} · ${site.settings.name}`;
}

const xmlEscape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * sitemap.xml: every page search engines may show (pages marked noindex are left out), and the
 * addresses of other pages the build made, e.g. the blog's.
 */
export function sitemapXml(site: Site, siteUrl: string, moreSlugs: readonly string[] = []): string {
  const slugs = [
    ...site.pages.filter((page) => !page.seo.noindex).map((page) => page.slug),
    ...moreSlugs,
  ];
  const urls = slugs.map((slug) => `  <url><loc>${xmlEscape(pageUrl(siteUrl, slug))}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/** robots.txt: everything may be read; it names the sitemap when the address is known. */
export function robotsTxt(siteUrl?: string): string {
  const rules = 'User-agent: *\nAllow: /\n';
  return siteUrl ? `${rules}\nSitemap: ${pageUrl(siteUrl, '')}sitemap.xml\n` : rules;
}

/** Open Graph wants language and country, e.g. "bg" → "bg_BG". */
function ogLocale(language: string): string {
  const [lang, country] = language.split('-');
  return `${lang}_${country ?? (lang === 'en' ? 'GB' : (lang ?? '').toUpperCase())}`;
}

/** JSON inside <script>: "<" is written as <, so no text can close the script early. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * Tags added to a page's <head> next to the title, description and og:title/og:description/
 * og:image that renderDocument already writes: the canonical address, more Open Graph details,
 * the card for sharing and the page as structured data (JSON-LD, schema.org WebPage).
 * Without `siteUrl` only the tags that need no full address are written.
 */
export function seoHead(page: Page, site: Site, siteUrl?: string): string {
  const esc = escapeHtml;
  const url = siteUrl ? pageUrl(siteUrl, page.slug) : undefined;
  const image = page.seo.image ? safeUrl(page.seo.image) : null;
  const absoluteImage =
    image && siteUrl && image.startsWith('/') ? `${siteUrl.replace(/\/+$/, '')}${image}` : image;
  const description = page.seo.description?.trim();

  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: pageTitle(page, site),
    ...(description && { description }),
    ...(url && { url }),
    inLanguage: site.settings.language,
    isPartOf: {
      '@type': 'WebSite',
      name: site.settings.name,
      ...(siteUrl && { url: pageUrl(siteUrl, '') }),
    },
  };

  return [
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    url ? `<meta property="og:url" content="${esc(url)}">` : '',
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${esc(site.settings.name)}">`,
    `<meta property="og:locale" content="${esc(ogLocale(site.settings.language))}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    absoluteImage ? `<meta name="twitter:image" content="${esc(absoluteImage)}">` : '',
    `<script type="application/ld+json">${scriptJson(data)}</script>`,
  ]
    .filter(Boolean)
    .join('\n');
}

const notFoundTexts: Record<string, { title: string; text: string; home: string }> = {
  bg: {
    title: 'Страницата не е намерена',
    text: 'Няма страница на този адрес. Може да е преместена или адресът да е сгрешен.',
    home: 'Към началната страница',
  },
  en: {
    title: 'Page not found',
    text: 'There is no page at this address. It may have moved, or the address may be mistyped.',
    home: 'Go to the home page',
  },
};

/**
 * The page hosts show for an unknown address (404.html), in the language of the site. With the
 * home page it has the site's own menu and footer around it, so a visitor who lost the way is
 * still on the site and can go on from there.
 */
export function notFoundPage(language: string, home?: Page): Page {
  const texts = notFoundTexts[language.split('-')[0] ?? ''] ?? notFoundTexts.en!;
  let next = 0;
  // Copies with their own ids, the same in every build.
  const copy = (block: Block): Block => {
    next += 1;
    return { ...block, id: `not-found-${next}`, children: block.children.map(copy) };
  };
  const around = (type: string) =>
    (home?.root.children ?? []).filter((block) => block.type === type).map(copy);
  const top = around('navigation');
  const bottom = around('footer');
  return createPage({
    id: 'not-found',
    slug: '404',
    title: texts.title,
    seo: { noindex: true },
    children: [
      ...top,
      newBlock('section', {
        id: 'not-found',
        children: [
          newBlock('heading', { id: 'not-found-title', props: { text: texts.title, level: 1 } }),
          newBlock('text', { id: 'not-found-text', props: { text: texts.text } }),
          newBlock('button', {
            id: 'not-found-home',
            props: { label: texts.home, href: '/' },
          }),
        ],
      }),
      ...bottom,
    ],
  });
}
