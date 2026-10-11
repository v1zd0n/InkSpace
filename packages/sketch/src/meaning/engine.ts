import type { BlockRegistry, SketchShape, SketchSignature } from '@ssb/blocks';

import type { Primitive } from '../recognize/classify.js';
import type { Box, PlacedShape } from '../types.js';
import { isAbove, isInside, sharesSpan } from './relations.js';

/**
 * Step 4 of the pipeline (A13): shapes and their places become block types.
 *
 * The rules are data: every block definition in @ssb/blocks lists its sketch signatures ("a
 * rectangle with an X inside is an image, score 0.95"), so a new block brings its own rules.
 * For each shape, every signature of every block is scored:
 *
 * - the shape must match (a short line counts as a "thick line", a line right under handwriting
 *   as an "underline");
 * - a signature with `contains` needs marks inside the shape, all of that kind (a box holding
 *   only zigzags is text; a box holding a picture and text is a section);
 * - proportions, size, place on the page and full width each halve (or more) the score when
 *   they do not fit;
 * - the result is multiplied by how sure the recognizer was about the shapes.
 *
 * The best block type wins; the next ones are kept as alternatives for "Did you mean…?" (A15).
 * Marks used by a signature (the X of an image) become part of that block.
 */

/** A recognized shape, or a palette shape that already says which sketch shape it is. */
export interface SketchMark extends Primitive {
  /** Set for palette shapes: no need to guess between line, thick line and underline. */
  shape?: SketchShape;
}

export interface BlockCandidate {
  id: string;
  type: string;
  box: Box;
  /** How sure the meaning layer is, 0 to 1 (already includes the recognizer's confidence). */
  confidence: number;
  /** Other block types that fit, best first. */
  alternatives: { type: string; score: number }[];
  /** The marks this block was read from: its own shape and the marks inside it it used. */
  marks: SketchMark[];
}

export interface Interpretation {
  candidates: BlockCandidate[];
  /** Marks no block fits (shown to people so they can redraw them). */
  ignored: SketchMark[];
}

export interface Sheet {
  width: number;
  height: number;
}

/** Below this score a mark is not turned into a block. */
export const minimumScore = 0.15;

const recognizedShape: Record<Primitive['kind'], SketchShape> = {
  rectangle: 'rectangle',
  circle: 'circle',
  line: 'line',
  triangle: 'triangle',
  x: 'x',
  zigzag: 'zigzag',
  check: 'checkmark',
  hamburger: 'hamburger',
};

const isFlat = (box: Box) => box.height <= Math.max(box.width * 0.25, 12);

/** The sketch shape of a mark, using its neighbours to tell an underline from a plain line. */
export function sketchShapeOf(
  mark: SketchMark,
  marks: readonly SketchMark[],
  sheet: Sheet,
): SketchShape {
  if (mark.shape) return mark.shape;
  const shape = recognizedShape[mark.kind];
  if (shape !== 'line' || !isFlat(mark.box)) return shape;
  if (underlined(mark, marks)) return 'underline';
  // Thickness cannot be measured from a mouse line; a short line is what people draw for titles.
  return mark.box.width < sheet.width * 0.6 ? 'thick-line' : 'line';
}

/** The handwriting (zigzag) a flat line sits right under, if any. */
function underlined(line: SketchMark, marks: readonly SketchMark[]): SketchMark | undefined {
  return marks.find(
    (other) =>
      other !== line &&
      other.kind === 'zigzag' &&
      isAbove(other.box, line.box, 15) &&
      line.box.y - (other.box.y + other.box.height) <= 40 &&
      sharesSpan(other.box, line.box, 'x'),
  );
}

type Size = 'small' | 'large' | 'medium';
type Aspect = 'wide' | 'tall' | 'square' | 'other';

function sizeOf(box: Box, sheet: Sheet): Size {
  if (box.width <= sheet.width * 0.3 && box.height <= sheet.width * 0.2) return 'small';
  if (box.width >= sheet.width * 0.6 || box.width * box.height >= sheet.width * sheet.width * 0.2) {
    return 'large';
  }
  return 'medium';
}

function aspectOf(box: Box): Aspect {
  const ratio = box.height === 0 ? Infinity : box.width / box.height;
  if (ratio >= 2) return 'wide';
  if (ratio <= 1 / 1.5) return 'tall';
  if (ratio >= 0.75 && ratio <= 1.33) return 'square';
  return 'other';
}

/** Direct marks inside each mark (not inside a smaller mark that is itself inside it). */
function directChildren(marks: readonly SketchMark[]): Map<SketchMark, SketchMark[]> {
  const children = new Map<SketchMark, SketchMark[]>(marks.map((mark) => [mark, []]));
  for (const mark of marks) {
    const parents = marks.filter((other) => other !== mark && isInside(mark.box, other.box));
    if (parents.length === 0) continue;
    const nearest = parents.reduce((best, other) =>
      other.box.width * other.box.height < best.box.width * best.box.height ? other : best,
    );
    children.get(nearest)!.push(mark);
  }
  return children;
}

interface Context {
  sheet: Sheet;
  top: number;
  bottom: number;
  children: readonly SketchMark[];
  childShapes: readonly SketchShape[];
}

/** How well one signature fits one mark, 0 to 1. */
export function signatureScore(
  signature: SketchSignature,
  mark: SketchMark,
  shape: SketchShape,
  context: Context,
): number {
  if (signature.shape !== shape) return 0;
  let factor = 1;
  if (signature.contains) {
    // Any kind of line counts as a line inside a box (a footer's line is often short).
    const family = (value: SketchShape) =>
      value === 'thick-line' || value === 'underline' ? 'line' : value;
    const { childShapes } = context;
    if (
      childShapes.length === 0 ||
      childShapes.some((child) => family(child) !== family(signature.contains!))
    ) {
      return 0;
    }
  }
  if (signature.aspect && aspectOf(mark.box) !== signature.aspect) factor *= 0.5;
  if (signature.size && sizeOf(mark.box, context.sheet) !== signature.size) factor *= 0.5;
  if (signature.fullWidth && mark.box.width < context.sheet.width * 0.75) factor *= 0.5;
  if (signature.position) {
    const extent = Math.max(context.bottom - context.top, 1);
    const near =
      signature.position === 'top'
        ? mark.box.y - context.top <= extent * 0.15
        : context.bottom - (mark.box.y + mark.box.height) <= extent * 0.15;
    if (!near) factor *= 0.4;
  }
  const used = signature.contains ? context.children : [];
  const sureness =
    [mark, ...used].reduce((sum, item) => sum + item.confidence, 0) / (used.length + 1);
  return signature.score * factor * sureness;
}

/** Reads the marks as blocks, using the sketch signatures of the registry's block types. */
export function interpret(
  marks: readonly SketchMark[],
  registry: BlockRegistry,
  sheet: Sheet,
): Interpretation {
  const definitions = registry.all().filter((definition) => definition.sketch.length > 0);
  const children = directChildren(marks);
  const top = Math.min(...marks.map((mark) => mark.box.y));
  const bottom = Math.max(...marks.map((mark) => mark.box.y + mark.box.height));
  const used = new Set<SketchMark>();
  const candidates: BlockCandidate[] = [];
  const ignored: SketchMark[] = [];
  // Handwriting with a line under it waits for its line: together they become one heading.
  const underlinedWords = new Set(
    marks
      .filter((mark) => sketchShapeOf(mark, marks, sheet) === 'underline')
      .map((line) => underlined(line, marks))
      .filter((words): words is SketchMark => Boolean(words)),
  );

  // Bigger marks first, so a box decides about the marks inside it before they stand alone.
  const ordered = [...marks].sort(
    (a, b) => b.box.width * b.box.height - a.box.width * a.box.height || a.box.y - b.box.y,
  );
  for (const mark of ordered) {
    if (used.has(mark) || underlinedWords.has(mark)) continue;
    const shape = sketchShapeOf(mark, marks, sheet);
    const inside = (children.get(mark) ?? []).filter((child) => !used.has(child));
    const context: Context = {
      sheet,
      top,
      bottom,
      children: inside,
      childShapes: inside.map((child) => sketchShapeOf(child, marks, sheet)),
    };

    const ranked = definitions
      .map((definition) => {
        const best = definition.sketch.reduce<{ score: number; signature?: SketchSignature }>(
          (current, signature) => {
            const score = signatureScore(signature, mark, shape, context);
            return score > current.score ? { score, signature } : current;
          },
          { score: 0 },
        );
        return { type: definition.type, ...best };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const winner = ranked[0];
    if (!winner || winner.score < minimumScore) {
      ignored.push(mark);
      continue;
    }
    const consumed = winner.signature?.contains ? inside : [];
    // An underline takes the handwriting above it: together they are one heading.
    const heading = shape === 'underline' ? underlined(mark, marks) : undefined;
    for (const item of [mark, ...consumed, ...(heading ? [heading] : [])]) used.add(item);
    const round = (value: number) => Math.round(value * 100) / 100;
    candidates.push({
      id: `candidate-${candidates.length + 1}`,
      type: winner.type,
      box: heading ? unionOf(mark.box, heading.box) : mark.box,
      // Shapes from the palette were chosen on purpose: nothing to be unsure about.
      confidence: [mark, ...consumed].every((item) => item.shape) ? 1 : round(winner.score),
      alternatives: ranked
        .slice(1, 4)
        .map((item) => ({ type: item.type, score: round(item.score) })),
      marks: [mark, ...consumed, ...(heading ? [heading] : [])],
    });
  }

  // Reading order: top to bottom, then left to right.
  candidates.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  return { candidates, ignored };
}

function unionOf(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** A palette shape as the marks it stands for, all with full confidence. */
export function paletteMarks(shape: PlacedShape): SketchMark[] {
  const box = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  const mark = (kind: Primitive['kind'], at: Box, sketchShape?: SketchShape): SketchMark => ({
    kind,
    box: at,
    confidence: 1,
    alternatives: [],
    strokeIds: [],
    ...(sketchShape && { shape: sketchShape }),
  });
  const inner = {
    x: box.x + box.width * 0.1,
    y: box.y + box.height * 0.1,
    width: box.width * 0.8,
    height: box.height * 0.8,
  };
  switch (shape.kind) {
    case 'box':
    case 'button':
      return [mark('rectangle', box, 'rectangle')];
    case 'image':
      return [mark('rectangle', box, 'rectangle'), mark('x', inner, 'x')];
    case 'video':
      return [mark('rectangle', box, 'rectangle'), mark('triangle', inner, 'triangle')];
    case 'circle':
      return [mark('circle', box, 'circle')];
    case 'heading':
      return [mark('line', box, 'thick-line')];
    case 'text':
      return [mark('zigzag', box, 'zigzag')];
    case 'menu':
      return [mark('hamburger', box, 'hamburger')];
  }
}
