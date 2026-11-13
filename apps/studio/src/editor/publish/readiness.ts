import { a11yMessage, type BlockRegistry, checkA11y } from '@ssb/blocks';
import { isPageLink, pageOfLink } from '@ssb/pages';
import type { DesignTokens, Page } from '@ssb/schema';

import { checkPairs, type ContrastPairId } from '../theme/themes';

/**
 * "Готов ли е сайтът?" before publishing: what would make the site hard to use or to find, page by
 * page – the blocks' own accessibility rules (`checkA11y` of `@ssb/blocks`: pictures without a
 * description, skipped heading levels, empty menus…), pages with nothing on them, menu links to
 * pages that are gone, pages without a description for search engines – and the theme's colours
 * that are hard to read. Pure: the dialog loads the pages and shows the list.
 */

export type ReadinessKind = 'block' | 'emptyPage' | 'brokenLink' | 'noDescription' | 'contrast';

export interface ReadinessProblem {
  kind: ReadinessKind;
  /** `must`: people will have trouble; `should`: worth doing. */
  level: 'must' | 'should';
  /** The page it is on; none for the theme. */
  pageId?: string;
  pageTitle?: string;
  /** The block to go to, when there is one. */
  blockId?: string;
  /** The words of a block's problem (from the block rules), or what is meant otherwise. */
  message?: string;
  /** The link that leads nowhere, or the pair of colours. */
  detail?: string;
}

/** A page that has nothing but its menu and footer (or empty sections). */
function emptyPage(page: Page): boolean {
  return page.root.children.every(
    (block) =>
      block.type === 'navigation' ||
      block.type === 'footer' ||
      ((block.type === 'section' || block.type === 'columns') && block.children.length === 0),
  );
}

export function siteReadiness(
  tokens: DesignTokens,
  pages: readonly Page[],
  registry: BlockRegistry,
  language: 'bg' | 'en',
): ReadinessProblem[] {
  const problems: ReadinessProblem[] = [];
  const entries = pages.map(({ id, slug, title }) => ({ id, slug, title }));
  for (const page of pages) {
    const on = { pageId: page.id, pageTitle: page.title };
    if (emptyPage(page)) problems.push({ kind: 'emptyPage', level: 'must', ...on });
    for (const issue of checkA11y(page, registry)) {
      problems.push({
        kind: 'block',
        level: issue.severity === 'error' ? 'must' : 'should',
        ...on,
        blockId: issue.blockId,
        message: a11yMessage(issue, language),
      });
    }
    for (const block of page.root.children) {
      if (block.type !== 'navigation' || typeof block.props.links !== 'string') continue;
      for (const line of block.props.links.split('\n')) {
        const href = line.slice(line.lastIndexOf('|') + 1).trim();
        if (line.includes('|') && isPageLink(href) && !pageOfLink(href, entries)) {
          problems.push({
            kind: 'brokenLink',
            level: 'must',
            ...on,
            blockId: block.id,
            detail: href,
          });
        }
      }
    }
    if (!page.seo.description?.trim()) {
      problems.push({ kind: 'noDescription', level: 'should', ...on });
    }
  }
  for (const { id, check } of checkPairs(tokens)) {
    if (!check.normalText) {
      problems.push({ kind: 'contrast', level: check.largeText ? 'should' : 'must', detail: id });
    }
  }
  // What troubles people first, then the rest; page order kept within each.
  return [
    ...problems.filter((problem) => problem.level === 'must'),
    ...problems.filter((problem) => problem.level === 'should'),
  ];
}

export type { ContrastPairId };
