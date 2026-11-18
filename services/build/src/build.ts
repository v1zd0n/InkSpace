import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve, sep } from 'node:path';

import {
  type FontFile,
  fontFaceCss,
  fontFiles,
  registry,
  renderDocument,
  siteFontIds,
} from '@ssb/blocks';
import type { PublishedPost } from '@ssb/content';
import { type Page, type Site, siteSchema, validate } from '@ssb/schema';

import {
  blogCss,
  blogIndexPage,
  type BlogPage,
  blogSlug,
  fillBlogPage,
  postPage,
  postPageSlug,
} from './blog.js';
import { notFoundPage, robotsTxt, seoHead, sitemapXml } from './seo.js';
import { iconHead, siteIconSvg, siteManifest } from './siteIcon.js';

/** A built site: file paths inside the output folder (with "/"), and their contents. */
export interface BuiltSite {
  files: Map<string, string | Uint8Array>;
  /** Problems that did not stop the build, e.g. a picture that could not be found. */
  warnings: string[];
}

export interface BuildOptions {
  /**
   * The public address of the site, e.g. https://pekarna.example.bg. Needed for sitemap.xml and
   * the canonical addresses; without it they are left out.
   */
  siteUrl?: string;
  /**
   * Reads an uploaded picture by its file name under /media (from the API's storage).
   * Null if it does not exist. Without it, pictures are left out with a warning.
   */
  readMedia?: (name: string) => Promise<Uint8Array | null>;
  /** The blog's published posts (B19): a list at /blog/ and a page for each post. */
  posts?: readonly PublishedPost[];
  /**
   * Trusted HTML added at the end of every page's <body>, e.g. the visit counter of the
   * runtime (B13). Never user content.
   */
  bodyEnd?: string;
  /** Reads a font file by its Fontsource path; by default from node_modules. */
  readFont?: (path: string) => Promise<Uint8Array>;
  /**
   * The site's own icon, an uploaded picture's file name under /media. Without it the site gets
   * one made from the first letter of its name on its primary colour (favicon.svg).
   */
  icon?: string;
}

/** The site cannot be built because it is not valid. `issues` say where and why. */
export class BuildError extends Error {
  constructor(readonly issues: string[]) {
    super(`The site is not valid:\n${issues.join('\n')}`);
    this.name = 'BuildError';
  }
}

/** Where a page goes in the output: "" → index.html, "za-nas" → za-nas/index.html. */
export function pagePath(slug: string): string {
  return slug ? `${slug}/index.html` : 'index.html';
}

const require = createRequire(import.meta.url);

const readFontFromPackages = async (path: string) => readFile(require.resolve(path));

/** Address of a font file in the built site. */
export const fontUrl = (file: FontFile) =>
  `/fonts/${file.font.id}-${file.subset}-${file.weight}.woff2`;

/** Uploaded pictures named in the HTML: src, href or content attributes under /media/. */
const mediaReference = /(?:src|href|content)="\/media\/([A-Za-z0-9._-]+)"/g;

/** Checks the site with the rules of @ssb/schema and the block registry. */
function checkSite(site: Site): void {
  const parsed = siteSchema.safeParse(site);
  const issues = parsed.success
    ? []
    : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  for (const page of site.pages ?? []) {
    const result = validate(page, registry);
    if (!result.ok) {
      issues.push(...result.issues.map((issue) => `page ${page.id}: ${issue.message}`));
    }
  }
  if (issues.length > 0) throw new BuildError(issues);
}

/**
 * Turns a saved site into static files: one HTML document per page (from the same
 * renderDocument as the editor preview, so the site looks exactly like the preview), the web
 * fonts of its theme and the pictures its pages use. Nothing runs on a server afterwards.
 */
export async function buildSite(site: Site, options: BuildOptions = {}): Promise<BuiltSite> {
  checkSite(site);
  const { siteUrl, readMedia, readFont = readFontFromPackages, posts = [] } = options;
  const files = new Map<string, string | Uint8Array>();
  const warnings: string[] = [];

  // The theme's fonts, and a handwriting font only when a heading has a handwritten word.
  const fontIds = siteFontIds(site.tokens, site.pages, registry);
  const fontCss = fontFaceCss(fontIds, fontUrl);
  for (const file of fontFiles(fontIds)) {
    files.set(fontUrl(file).slice(1), await readFont(file.path));
  }

  const media = new Set<string>();
  const render = (page: Page, path: string, blog?: BlogPage) => {
    const head = [
      seoHead(page, site, siteUrl),
      iconHead(site, options.icon),
      fontCss && `<style>\n${fontCss}\n</style>`,
      blog && `<style>\n${blogCss}\n</style>`,
    ];
    const rendered = renderDocument(page, {
      registry,
      tokens: site.tokens,
      settings: site.settings,
      mode: 'publish',
      head: head.filter(Boolean).join('\n'),
      ...(options.bodyEnd && { bodyEnd: options.bodyEnd }),
    });
    const html = blog ? fillBlogPage(rendered, blog) : rendered;
    files.set(path, html);
    for (const match of html.matchAll(mediaReference)) media.add(match[1] as string);
  };
  for (const page of site.pages) render(page, pagePath(page.slug));

  const blogSlugs: string[] = [];
  if (posts.length > 0) {
    if (site.pages.some((page) => page.slug === blogSlug)) {
      warnings.push(`A page has the address /${blogSlug}/, so the list of posts was left out`);
    } else {
      const index = blogIndexPage(site, posts);
      render(index.page, pagePath(blogSlug), index);
      blogSlugs.push(blogSlug);
    }
    for (const post of posts) {
      const blog = postPage(site, post);
      render(blog.page, pagePath(postPageSlug(post)), blog);
      blogSlugs.push(postPageSlug(post));
    }
  }
  // Static hosts (Cloudflare Pages, Netlify, GitHub Pages) show 404.html for unknown addresses.
  render(
    notFoundPage(
      site.settings.language,
      site.pages.find((page) => page.slug === ''),
    ),
    '404.html',
  );
  if (!options.icon) files.set('favicon.svg', siteIconSvg(site));
  files.set('site.webmanifest', siteManifest(site, options.icon));

  files.set('robots.txt', robotsTxt(siteUrl));
  if (siteUrl) files.set('sitemap.xml', sitemapXml(site, siteUrl, blogSlugs));

  for (const name of media) {
    const bytes = readMedia ? await readMedia(name) : null;
    if (bytes) files.set(`media/${name}`, bytes);
    else warnings.push(`Missing picture /media/${name}`);
  }

  return { files, warnings };
}

/** Writes a built site into a folder (created if needed), ready to put on any static host. */
export async function writeSite(built: BuiltSite, folder: string): Promise<void> {
  const root = resolve(folder);
  for (const [path, contents] of built.files) {
    const target = resolve(root, path);
    if (!target.startsWith(root + sep)) throw new Error(`The path ${path} is outside the folder`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
}
