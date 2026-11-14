import { parseMenuLinks } from '@ssb/blocks';
import type { Block, Page } from '@ssb/schema';

import type { SiteCheck, SiteCheckProblem } from '../api/client';

function* blocksOf(block: Block): Generator<Block> {
  for (const child of block.children) {
    yield child;
    yield* blocksOf(child);
  }
}

/** Links to other sites that the stand-in API takes as broken (like a 404 there). */
const brokenHost = /(^|\.)(invalid|nyama\.example)$/;

/**
 * The stand-in for `POST /projects/{id}/site-check`: the real API reads the built files; this
 * reads the pages' blocks, which is enough to try the panel in development and tests. It finds
 * links to pages that are not there, pages without a main heading and "broken" links to other
 * sites (hosts ending in `.invalid` or `nyama.example`).
 */
export function mockSiteCheck(pages: readonly Page[], url: string): SiteCheck {
  const problems: SiteCheckProblem[] = [];
  const addresses = new Set(pages.map((page) => (page.slug ? `/${page.slug}/` : '/')));
  for (const page of pages) {
    const at = {
      address: page.slug ? `/${page.slug}/` : '/',
      pageId: page.id,
      pageTitle: page.title,
    };
    const blocks = [...blocksOf(page.root)];
    if (!blocks.some((block) => block.type === 'heading' && block.props.level === 1)) {
      problems.push({ kind: 'noH1', level: 'should', ...at });
    }
    for (const block of blocks) {
      const hrefs =
        block.type === 'navigation' && typeof block.props.links === 'string'
          ? parseMenuLinks(block.props.links).map((link) => link.href)
          : typeof block.props.href === 'string'
            ? [block.props.href]
            : [];
      for (const href of hrefs) {
        if (/^https?:\/\//.test(href)) {
          if (brokenHost.test(new URL(href).hostname)) {
            problems.push({
              kind: 'brokenExternal',
              level: 'must',
              ...at,
              blockId: block.id,
              detail: href,
            });
          }
        } else if (href.startsWith('/')) {
          const path = href.split(/[?#]/)[0] ?? '';
          const address = path.endsWith('/') ? path : `${path}/`;
          // The blog's pages are built from its posts, not from pages of the site.
          const blog = address.startsWith('/blog/');
          if (!addresses.has(address) && !blog && !/\.\w+$/.test(path)) {
            problems.push({
              kind: 'missingFile',
              level: 'must',
              ...at,
              blockId: block.id,
              detail: href,
            });
          }
        }
      }
    }
  }
  problems.sort((a, b) => (a.level === b.level ? 0 : a.level === 'must' ? -1 : 1));
  return {
    checkedAt: new Date().toISOString(),
    url,
    pages: pages.length + 1,
    bytes: 180_000 * pages.length,
    problems,
    externalChecked: 0,
    externalSkipped: 0,
  };
}
