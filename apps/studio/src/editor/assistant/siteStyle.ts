import type { TokensPatch } from '@ssb/schema';

import { uploadMedia } from '../../api/blog';
import type { LandscapeDeps } from '../../art/landscape/paintLandscape';
import { layerPicture } from '../../art/landscape/paintLandscape';
import { lessMotion } from '../../art/snail/motion';
import { useEditorStore } from '../editorStore';
import { landLayers, openingScene } from './siteLand';
import type { SiteProposal } from './siteParts';

/**
 * "Друг стил": the site the snail made, shown in another direction's colours, letters and corners
 * with one press. The land behind its opening is painted again in the new colours. One step to
 * undo for the theme and one for the land, as every change.
 */

/** Changes what is on the screen behind one stroke of a brush, where the browser can. */
export function brushOver(change: () => void, page: Document = document): void {
  if (typeof page.startViewTransition !== 'function' || lessMotion()) {
    change();
    return;
  }
  page.documentElement.dataset.restyle = 'yes';
  const transition = page.startViewTransition(change);
  void transition.finished.finally(() => {
    delete page.documentElement.dataset.restyle;
  });
}

/** Shows the open site in a style; its land follows as soon as it is painted. */
export async function applyStyle(
  projectId: string,
  proposal: SiteProposal,
  tokens: TokensPatch,
  label: string,
  deps: LandscapeDeps = {
    picture: layerPicture,
    upload: (blob, name) => uploadMedia(projectId, blob, name),
  },
): Promise<void> {
  brushOver(() =>
    useEditorStore.getState().applySite([{ type: 'updateTokens', patch: tokens }], label),
  );
  const scene = openingScene(proposal);
  if (!scene) return;
  const layers = await landLayers({ ...proposal, tokens }, deps);
  const { page, apply } = useEditorStore.getState();
  const open = page?.root.children.find((block) => block.id === scene.id);
  // A painted picture is there already (it has no nearer layers): it stays.
  if (!layers || !open?.props.midground) return;
  apply([{ type: 'updateProps', id: scene.id, patch: { ...layers } }], label);
}
