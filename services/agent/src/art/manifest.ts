import { readFile } from 'node:fs/promises';
import { z } from 'zod';

import { kitIds } from './kits.js';

/**
 * A list of pictures to paint (a JSON file next to where they are used): for each its id, the
 * style, a scene or a cut-out, and what is in it. The art command paints candidates of each into
 * .local/art/<name>/<id>/, and the chosen one goes, as WebP, into `out`.
 */
export const artImageSchema = z.object({
  /** Also its file name: "event-scene" → event-scene.webp. */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kit: z.enum(kitIds),
  kind: z.enum(['scene', 'cutout']),
  /** What is in the picture, in English. */
  subject: z.string().min(10).max(1500),
  palette: z.string().max(200).optional(),
  /** Where the words of the plaque will stand over a scene. */
  space: z.enum(['left', 'center', 'right']).optional(),
  candidates: z.number().int().min(1).max(4).default(3),
  /** Upscale on AI Horde (needs kudos); otherwise the picture is enlarged when it is saved. */
  upscale: z.boolean().default(false),
  /** How wide the picture is on the site, in px (scenes are painted larger and upscaled). */
  width: z.number().int().min(160).max(2560).optional(),
});
export type ArtImage = z.infer<typeof artImageSchema>;

export const manifestSchema = z.object({
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  /** Where the chosen pictures go, from the root of the repository. */
  out: z
    .string()
    .min(1)
    .refine((path) => !path.startsWith('/') && !path.split(/[\\/]/).includes('..'), {
      message: 'A path inside the repository',
    }),
  images: z
    .array(artImageSchema)
    .min(1)
    .refine((images) => new Set(images.map((image) => image.id)).size === images.length, {
      message: 'Every picture needs its own id',
    }),
});
export type ArtManifest = z.infer<typeof manifestSchema>;

export async function loadManifest(path: string): Promise<ArtManifest> {
  return manifestSchema.parse(JSON.parse(await readFile(path, 'utf8')));
}

/** The size a picture is painted at: a wide scene to be upscaled twice, or a square cut-out. */
export function paintedSize(image: ArtImage): { width: number; height: number } {
  return image.kind === 'scene' ? { width: 1344, height: 768 } : { width: 1024, height: 1024 };
}

/** How wide the chosen picture is saved: scenes fill a screen, cut-outs stay small. */
export function savedWidth(image: ArtImage): number {
  return image.width ?? (image.kind === 'scene' ? 1920 : 720);
}
