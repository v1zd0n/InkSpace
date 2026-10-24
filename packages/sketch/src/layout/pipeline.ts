import type { BlockRegistry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';

import {
  type BlockCandidate,
  interpret,
  paletteMarks,
  type SketchMark,
} from '../meaning/engine.js';
import { preprocess } from '../preprocess.js';
import type { Recognizer } from '../recognize/classify.js';
import type { Sketch } from '../types.js';
import { buildLayout } from './build.js';

export interface SketchToPageOptions {
  registry: BlockRegistry;
  recognizer: Recognizer;
  /** Tremor tolerance: stronger smoothing before recognition. */
  tremor?: boolean;
}

export interface SketchToPageResult {
  /** The page's top-level blocks. */
  blocks: Block[];
  candidates: BlockCandidate[];
  /** Marks no block fits. */
  ignored: SketchMark[];
}

/**
 * The whole pipeline: clean and group the strokes (A11), recognize each glyph (A12), add the
 * palette shapes, read them as blocks (A13) and lay the blocks out (A14).
 */
export function sketchToPage(sketch: Sketch, options: SketchToPageOptions): SketchToPageResult {
  const glyphs = preprocess(sketch, { tremor: options.tremor ?? false });
  const marks: SketchMark[] = [
    ...glyphs.map((glyph) => options.recognizer.recognize(glyph)),
    ...sketch.shapes.flatMap(paletteMarks),
  ];
  if (marks.length === 0) return { blocks: [], candidates: [], ignored: [] };
  const { candidates, ignored } = interpret(marks, options.registry, sketch);
  return { blocks: buildLayout(candidates, sketch.width), candidates, ignored };
}
