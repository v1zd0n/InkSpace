import { type Block, findBlock, type Operation, type Page } from '@ssb/schema';

import { uploadMedia } from '../../api/blog';
import type { LayerName } from '../../art/landscape/landscape';
import {
  type LandscapeDeps,
  layerPicture,
  paintLandscape,
} from '../../art/landscape/paintLandscape';
import type { SiteProposal } from './siteParts';

/**
 * The land of a site the snail made: painted in the studio in under a second, in the colours of
 * the site, and put behind its opening before the site is built – so a site has its world from
 * the first moment, long before the pictures come from the free queue.
 */

/** The scene at the start of the site, if it has one. */
export function openingScene(proposal: SiteProposal): Block | undefined {
  return proposal.pages[0]?.blocks.find((block) => block.type === 'scene');
}

/** The proposal with its land behind the opening. */
export function withLand(
  proposal: SiteProposal,
  layers: Readonly<Record<LayerName, string>>,
): SiteProposal {
  const scene = openingScene(proposal);
  if (!scene) return proposal;
  const [home, ...rest] = proposal.pages;
  return {
    ...proposal,
    pages: [
      {
        ...home!,
        blocks: home!.blocks.map((block) =>
          block.id === scene.id ? { ...block, props: { ...block.props, ...layers } } : block,
        ),
      },
      ...rest,
    ],
  };
}

/** The layers of the land of a proposal, painted and uploaded; null when it has none. */
export async function landLayers(
  proposal: SiteProposal,
  deps: LandscapeDeps,
): Promise<Record<LayerName, string> | null> {
  const colours = proposal.tokens.colors;
  if (
    !proposal.landscape ||
    !openingScene(proposal) ||
    !colours?.primary ||
    !colours.secondary ||
    !colours.background ||
    !colours.text ||
    !colours.accent
  )
    return null;
  try {
    return await paintLandscape(
      {
        ...proposal.landscape,
        palette: {
          primary: colours.primary,
          secondary: colours.secondary,
          background: colours.background,
          text: colours.text,
          accent: colours.accent,
        },
        seed: proposal.world.name,
      },
      deps,
    );
  } catch {
    // The site is made without it: its opening is a sky in the colours of the theme.
    return null;
  }
}

/** The proposal with its land painted and uploaded; as it was when it has none or it fails. */
export async function landedProposal(
  projectId: string,
  proposal: SiteProposal,
  deps: LandscapeDeps = {
    picture: layerPicture,
    upload: (blob, name) => uploadMedia(projectId, blob, name),
  },
): Promise<SiteProposal> {
  const layers = await landLayers(proposal, deps);
  return layers ? withLand(proposal, layers) : proposal;
}

/** A painted scene in place of the drawn land: its nearer layers go out in the same step. */
export function withoutLand(page: Page, operation: Operation): Operation {
  if (operation.type !== 'updateProps') return operation;
  const block = findBlock(page, operation.id)?.block;
  if (block?.type !== 'scene') return operation;
  const gone = (['midground', 'foreground'] as const).filter((prop) => block.props[prop]);
  return gone.length
    ? {
        ...operation,
        patch: { ...operation.patch, ...Object.fromEntries(gone.map((prop) => [prop, ''])) },
      }
    : operation;
}
