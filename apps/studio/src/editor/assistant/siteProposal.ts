import { menuLinks, type PageEntry } from '@ssb/pages';
import type { Block, DesignTokens } from '@ssb/schema';

import {
  createPage,
  deletePage,
  getPage,
  getSite,
  type LoadedSite,
  saveOperations,
  saveSiteOperations,
} from '../../api/pages';
import { pageOperations } from '../../wizard/buildSite';
import type { SiteProposal } from './siteParts';

/** The API calls a whole site needs (replaced in tests). */
export const siteApi = {
  getSite,
  getPage,
  createPage,
  deletePage,
  saveOperations,
  saveSiteOperations,
};
export type SiteApi = typeof siteApi;

/** A site made from a proposal, with what is needed to put the old one back. */
export interface AppliedSite {
  proposalId: string;
  homeId: string;
  /** The pages of the proposal in its order: the home page, then the new ones. */
  pageIds: string[];
  createdPageIds: string[];
  before: { tokens: DesignTokens; home: Block[] };
}

/** The home page of a site: the one at the site's address, else the first. */
export function homeOf(site: Pick<LoadedSite, 'pages'>): string | undefined {
  return (site.pages.find((page) => page.slug === '') ?? site.pages[0])?.id;
}

/**
 * The blocks of a page with its menus joining every page of the site (a link to each page first,
 * then the page's own places), as the studio keeps menus everywhere (@ssb/pages).
 */
export function withMenus(blocks: readonly Block[], pages: readonly PageEntry[]): Block[] {
  if (pages.length < 2) return structuredClone([...blocks]);
  return blocks.map((block) =>
    block.type === 'navigation'
      ? {
          ...structuredClone(block),
          props: {
            ...block.props,
            links: menuLinks(typeof block.props.links === 'string' ? block.props.links : '', pages),
          },
        }
      : structuredClone(block),
  );
}

/**
 * Makes the site of a proposal, with operations like every change: the theme of its direction,
 * its home page in place of the current one, and its other pages as new pages (each with menus
 * that join them all). `onStep` hears how far it is (steps done, of all).
 */
export async function applySiteProposal(
  projectId: string,
  proposal: SiteProposal,
  api: SiteApi = siteApi,
  onStep: (done: number, total: number) => void = () => undefined,
): Promise<AppliedSite> {
  // The theme, each new page, and the words of each page.
  const total = 2 * proposal.pages.length;
  let done = 0;
  const step = () => onStep(++done, total);

  const site = await api.getSite(projectId);
  const homeId = homeOf(site);
  if (!homeId) throw new Error('The project has no home page');
  const home = await api.getPage(projectId, homeId);
  const before = {
    tokens: structuredClone(site.tokens),
    home: structuredClone(home.page.root.children),
  };

  await api.saveSiteOperations(projectId, site.version, [
    { type: 'updateTokens', patch: proposal.tokens },
  ]);
  step();

  const createdPageIds: string[] = [];
  try {
    for (const page of proposal.pages.slice(1)) {
      const created = await api.createPage(projectId, page.title);
      createdPageIds.push(created.page.id);
      step();
    }
    const entries: PageEntry[] = (await api.getSite(projectId)).pages.map(
      ({ id, slug, title }) => ({
        id,
        slug,
        title,
      }),
    );
    const pageIds = [homeId, ...createdPageIds];
    for (const [index, page] of proposal.pages.entries()) {
      const loaded = await api.getPage(projectId, pageIds[index]!);
      await api.saveOperations(
        projectId,
        pageIds[index]!,
        loaded.version,
        pageOperations(loaded.page, withMenus(page.blocks, entries)),
      );
      step();
    }
    return { proposalId: proposal.id, homeId, pageIds, createdPageIds, before };
  } catch (error) {
    // Half a site is worse than none: what was made is taken back before the error is said.
    await restoreSite(
      projectId,
      { proposalId: proposal.id, homeId, pageIds: [], createdPageIds, before },
      api,
    ).catch(() => undefined);
    throw error;
  }
}

/** Puts back the site from before: its theme, its home page, and no new pages. */
export async function restoreSite(
  projectId: string,
  applied: AppliedSite,
  api: SiteApi = siteApi,
): Promise<void> {
  const site = await api.getSite(projectId);
  const { colors, fonts, spacing, radii } = applied.before.tokens;
  await api.saveSiteOperations(projectId, site.version, [
    { type: 'updateTokens', patch: { colors, fonts, spacing, radii } },
  ]);
  for (const id of applied.createdPageIds) await api.deletePage(projectId, id);
  const home = await api.getPage(projectId, applied.homeId);
  await api.saveOperations(
    projectId,
    applied.homeId,
    home.version,
    pageOperations(home.page, applied.before.home),
  );
}
