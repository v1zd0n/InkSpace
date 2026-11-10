import { generateIllustration, type HordeSettings } from './horde.js';
import { reviewIllustration } from './imagePlanner.js';
import { DrawingProviderError, type ProviderSettings } from './provider.js';
import type { DrawingRequest, GenerationProgress } from './protocol.js';

/** A rejected candidate stays off the canvas; one corrective attempt shares the same deadline. */
export async function generateCheckedIllustration(
  request: DrawingRequest,
  settings: ProviderSettings,
  imageSettings: HordeSettings,
  signal: AbortSignal,
  progress: (part: GenerationProgress) => void,
  send = fetch,
  { generate = generateIllustration, review = reviewIllustration } = {},
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(imageSettings.waitMs)]);
  let feedback: string[] = [];
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt) progress({ phase: 'correcting' });
      const result = await generate(
        request,
        settings,
        imageSettings,
        deadline,
        progress,
        send,
        undefined,
        undefined,
        feedback,
      );
      if (!result.drawing.image) throw new DrawingProviderError('drawing_invalid_art', 502);
      progress({ phase: 'checking' });
      const assessment = await review(result.drawing.image, request, settings, deadline, send);
      if (assessment.ok) return result;
      feedback = assessment.issues;
    }
    throw new DrawingProviderError('drawing_quality_rejected', 502);
  } catch (error) {
    if (deadline.aborted && !signal.aborted)
      throw new DrawingProviderError('drawing_image_timeout', 503);
    throw error;
  }
}
