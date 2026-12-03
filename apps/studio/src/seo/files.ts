import { helpArticles } from '../help/articles';
import { paths } from '../paths';

/**
 * What search engines and link previews read about the studio, made when it is built
 * (the `ssb-seo` plugin in vite.config.ts): robots.txt, sitemap.xml and the tags in the head of
 * index.html. Only the public pages are for search engines; everything behind the login is not.
 */

/** The pages anyone can read without an account, in the order of the sitemap. */
export function sitemapPaths(): string[] {
  return [
    paths.home,
    paths.help,
    ...helpArticles.map((article) => paths.helpArticle(article.id)),
    paths.accessibility,
    paths.privacy,
    paths.terms,
    paths.register,
  ];
}

/**
 * Addresses that search engines should not crawl: the studio behind the login, the links of
 * invitations and sign-in, the API and uploaded pictures.
 */
export const disallowedPrefixes = [
  '/api/',
  '/media/',
  '/__assistant/',
  '/p/',
  '/projects',
  '/profile',
  '/u/',
  '/friends',
  '/rooms/',
  '/invite/',
  '/join/',
  '/new',
  '/lab/',
  '/dev/',
  '/auth/',
  '/logout',
  '/forgot-password',
  '/reset-password',
] as const;

/** Whether robots.txt keeps search engines away from this path. */
export function isDisallowed(path: string): boolean {
  return disallowedPrefixes.some((prefix) => path.startsWith(prefix));
}

/**
 * The studio's public address without a trailing slash (`https://inkspace.app`), from
 * `VITE_PUBLIC_URL`; null when it is missing or not an http(s) address, so nothing that needs
 * a full address (the sitemap, og:url, og:image) is made with a wrong one.
 */
export function publicOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  return url.origin;
}

export function robotsTxt(origin: string | null): string {
  const lines = [
    'User-agent: *',
    'Allow: /',
    ...disallowedPrefixes.map((prefix) => `Disallow: ${prefix}`),
  ];
  if (origin) lines.push('', `Sitemap: ${origin}/sitemap.xml`);
  return `${lines.join('\n')}\n`;
}

export function sitemapXml(origin: string, pagePaths: readonly string[]): string {
  const urls = pagePaths.map((path) => `  <url><loc>${escapeXml(origin + path)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/** The picture of link previews (public/og-image.jpg), and its size. */
export const previewImage = { path: '/og-image.jpg', width: 1200, height: 630 } as const;

export interface HeadTexts {
  /** The name of the app ("InkSpace"). */
  name: string;
  /** The title of the start page, also the title before the studio has loaded. */
  title: string;
  description: string;
  imageAlt: string;
}

/**
 * index.html with its title and description set, and the tags for link previews (Open Graph,
 * X/Twitter) and search engines (JSON-LD) added to the head. Without the public address, the
 * tags that need a full address are left out.
 */
export function withSeoHead(html: string, texts: HeadTexts, origin: string | null): string {
  const meta = (attribute: 'name' | 'property', key: string, content: string) =>
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`;
  const tags = [
    meta('name', 'description', texts.description),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', texts.name),
    meta('property', 'og:locale', 'bg_BG'),
    meta('property', 'og:title', texts.title),
    meta('property', 'og:description', texts.description),
    meta('name', 'twitter:card', origin ? 'summary_large_image' : 'summary'),
  ];
  if (origin) {
    tags.push(
      meta('property', 'og:url', `${origin}/`),
      meta('property', 'og:image', origin + previewImage.path),
      meta('property', 'og:image:width', String(previewImage.width)),
      meta('property', 'og:image:height', String(previewImage.height)),
      meta('property', 'og:image:alt', texts.imageAlt),
    );
  }
  const app: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: texts.name,
    description: texts.description,
    applicationCategory: 'DesignApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    inLanguage: ['bg', 'en'],
    ...(origin ? { url: `${origin}/`, image: origin + previewImage.path } : {}),
  };
  // `<` inside the script would let a text close it early.
  const jsonLd = JSON.stringify(app).replace(/</g, '\\u003c');
  tags.push(`<script type="application/ld+json">${jsonLd}</script>`);

  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(texts.title)}</title>`)
    .replace(/\s*<meta\s+name="description"[^>]*>/, '')
    .replace(/\s*<\/head>/, `\n    ${tags.join('\n    ')}\n  </head>`);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(text: string): string {
  return escapeHtml(text).replace(/'/g, '&apos;');
}
