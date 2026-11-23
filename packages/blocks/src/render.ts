import {
  type Block,
  blockIdPattern,
  type DesignTokens,
  type Page,
  type SiteSettings,
} from '@ssb/schema';

import { parseProps } from './a11y.js';
import { blockClass, generateCss, typeClass } from './css.js';
import type { RenderContext } from './defineBlock.js';
import { escapeHtml, safeUrl } from './html.js';
import { interactionsFor } from './interactions.js';
import type { BlockRegistry } from './registry.js';
import { stringsFor } from './strings.js';

export interface RenderOptions {
  registry: BlockRegistry;
  /** "editor" adds data-block-id and data-block-type for the live preview. Default "publish". */
  mode?: 'editor' | 'publish';
  /** Language of the site, for its built-in texts. Default "bg". */
  language?: string;
}

function createContext({
  registry,
  mode = 'publish',
  language = 'bg',
}: RenderOptions): RenderContext {
  const safeId = (block: Block) => blockIdPattern.test(block.id);

  const context: RenderContext = {
    mode,
    strings: stringsFor(language),
    esc: escapeHtml,
    url: safeUrl,
    cls: (block, ...extra) =>
      [typeClass(block.type), ...(safeId(block) ? [blockClass(block.id)] : []), ...extra].join(' '),
    attrs: (block) =>
      mode === 'editor' && safeId(block)
        ? ` data-block-id="${block.id}" data-block-type="${escapeHtml(block.type)}"`
        : '',
    children: (block) => block.children.map((child) => context.render(child)).join(''),
    render: (block) => {
      const definition = registry.get(block.type);
      // Comments never repeat user data, so nothing can break out of them.
      if (!definition) return '<!-- unknown block type -->';
      const props = parseProps(definition, block);
      if (!props) return '<!-- block with invalid settings -->';
      return definition.render({ ...block, props }, context);
    },
  };
  return context;
}

/** HTML of one block and everything inside it. */
export function renderBlock(block: Block, options: RenderOptions): string {
  return createContext(options).render(block);
}

/** HTML of a page's body: skip link, main content and footer. */
export function renderPage(page: Page, options: RenderOptions): string {
  return renderBlock(page.root, options);
}

export interface DocumentOptions extends RenderOptions {
  tokens: DesignTokens;
  settings: SiteSettings;
  /** Trusted HTML added to <head>, e.g. the studio's preview script. Never user content. */
  head?: string;
  /** Trusted HTML added at the end of <body>. Never user content. */
  bodyEnd?: string;
}

/**
 * A complete HTML document for a page: the same function feeds the editor preview and the
 * published site, so both always look the same.
 */
export function renderDocument(page: Page, options: DocumentOptions): string {
  const { settings, tokens } = options;
  const esc = escapeHtml;
  const title = page.seo.title?.trim() || `${page.title} · ${settings.name}`;
  const description = page.seo.description?.trim();
  const image = page.seo.image ? safeUrl(page.seo.image) : null;

  const meta = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    description ? `<meta name="description" content="${esc(description)}">` : '',
    page.seo.noindex ? '<meta name="robots" content="noindex">' : '',
    `<meta property="og:title" content="${esc(title)}">`,
    description ? `<meta property="og:description" content="${esc(description)}">` : '',
    image ? `<meta property="og:image" content="${esc(image)}">` : '',
  ].filter(Boolean);

  const css = generateCss(page, { tokens, registry: options.registry });
  const language = { ...options, language: options.language ?? settings.language };
  const body = renderPage(page, language);
  const interactions = interactionsFor(body);

  return [
    '<!doctype html>',
    `<html lang="${esc(settings.language)}">`,
    '<head>',
    ...meta,
    `<style>\n${css}\n</style>`,
    ...(options.head ? [options.head] : []),
    '</head>',
    '<body>',
    body,
    ...(interactions ? [interactions] : []),
    ...(options.bodyEnd ? [options.bodyEnd] : []),
    '</body>',
    '</html>',
  ].join('\n');
}
