import type { Block } from '@ssb/schema';
import { z } from 'zod';

import { type ArtSlot, artSlotSchema } from '../editor/assistant/siteParts';
import { readStorage, safeSessionStorage, writeStorage } from '../utils/storage';
import { artPlaces } from './buildSite';
import manifest from './templates/art/manifest.json' with { type: 'json' };

/** The cut-outs that are the character of their world (the others are its objects). */
const characters = new Set(['event-owl', 'business-cat', 'organisation-hedgehog', 'blog-cat']);

const pictureOf = new Map(manifest.images.map((image) => [image.id, image]));

/**
 * The pictures of a ready-made site as the snail's work, to paint them again for this site
 * only: the scene first, then the character, then the objects, each once with the other places
 * it stands (the owl of the opening, seen again beside the questions). Read from the site's
 * blocks before the pictures got their addresses (`buildBlocks`), so a part left out, or a
 * photo in the place of the painting, has none. Each picture keeps its style, colours and the
 * calm part for words; the agent writes its subject for the site (`adapt`).
 */
export function templateArtSlots(
  blocks: readonly Block[],
  site: { name: string; about: string },
): ArtSlot[] {
  const places = artPlaces(blocks);
  const ids = [...new Set(places.map((place) => place.id))];
  let props = 0;
  const slots = ids.flatMap((id) => {
    const picture = pictureOf.get(id);
    const [first, ...others] = places.filter((place) => place.id === id);
    if (!picture || !first) return [];
    const scene = picture.kind === 'scene';
    const slot = scene
      ? 'scene'
      : characters.has(id)
        ? 'character'
        : props++ === 0
          ? 'prop1'
          : 'prop2';
    return [
      artSlotSchema.parse({
        slot,
        page: 0,
        blockId: first.blockId,
        prop: first.prop,
        kind: picture.kind,
        subject: picture.subject,
        kit: picture.kit,
        palette: 'palette' in picture ? picture.palette : '',
        ...('space' in picture ? { space: picture.space } : {}),
        ...(others.length ? { more: others.map(({ blockId, prop }) => ({ blockId, prop })) } : {}),
        adapt: { name: site.name.trim().slice(0, 80), about: site.about.trim().slice(0, 600) },
      }),
    ];
  });
  // The scene, then the character, then the objects: the order people notice them in.
  const rank = { scene: 0, character: 1, prop1: 2, prop2: 3 };
  return slots.sort((a, b) => rank[a.slot] - rank[b.slot]);
}

const jobKey = 'ssb.snail.templatePictures';
const jobSchema = z.object({ projectId: z.string(), slots: z.array(artSlotSchema).max(4) });

/** Keeps the pictures to paint for a new site until its editor opens (in this tab only). */
export function keepTemplatePainting(projectId: string, slots: readonly ArtSlot[]): void {
  writeStorage(safeSessionStorage(), jobKey, JSON.stringify({ projectId, slots }));
}

/** The pictures kept for this project, once: they are forgotten as they are taken. */
export function takeTemplatePainting(projectId: string): ArtSlot[] | null {
  const storage = safeSessionStorage();
  const text = readStorage(storage, jobKey);
  if (!text) return null;
  writeStorage(storage, jobKey, '');
  try {
    const job = jobSchema.parse(JSON.parse(text));
    return job.projectId === projectId && job.slots.length ? job.slots : null;
  } catch {
    return null;
  }
}
