import { registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';
import { blockCatalogue } from '@ssb/sketch';

import { api, type Schemas, unwrap } from './client';

export type SketchImprovement = Schemas['SketchImprovement'];

export interface ImproveRequest {
  /** The sheet as a picture (a PNG data URL, or SVG where no canvas can draw). */
  image: string;
  /** The pipeline's draft of the page. */
  draft: readonly Block[];
  language: 'bg' | 'en';
}

/**
 * Asks the AI model to improve the page drafted from a drawing (A23). The answer is not checked
 * here: the caller passes its blocks through `checkImprovement` of @ssb/sketch before it shows
 * them.
 */
export async function improveSketch(
  projectId: string,
  { image, draft, language }: ImproveRequest,
  signal?: AbortSignal,
): Promise<SketchImprovement> {
  return unwrap(
    await api.POST('/projects/{projectId}/sketch/improve', {
      params: { path: { projectId } },
      body: {
        image,
        draft: draft as unknown as Record<string, unknown>[],
        blocks: blockCatalogue(registry),
        language,
      },
      signal,
    }),
  );
}
