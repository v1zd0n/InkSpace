import { boundsOf, type Point } from '../geometry.js';
import type { Glyph } from '../preprocess.js';
import type { Box } from '../types.js';
import { cloudScore, greedyCloudMatch, toCloud } from './dollarP.js';
import { type GlyphFeatures, glyphFeatures } from './features.js';
import {
  defaultTemplates,
  type PrimitiveKind,
  primitiveKinds,
  type Template,
} from './templates.js';

/**
 * Step 3 of the pipeline (A12): what each glyph is. Two opinions are combined:
 *
 * - $P (dollarP.ts) compares the whole cloud with every template; its best score per kind says
 *   how much the glyph looks like that kind overall.
 * - Geometry (features.ts, ShortStraw) checks the rules a person would use: closed or open, how
 *   many straight pieces, the angles at the corners, how round, how many strokes.
 *
 * Each kind gets 55 % of its $P score (relative to the best kind) plus 45 % of its geometry
 * score. The kind with the highest total wins. Its confidence is that total, lowered when the
 * runner-up is close (a clear winner is trusted more than a narrow one). The next two kinds are
 * kept as alternatives for "Did you mean…?" (A15).
 */

/** A recognized shape. */
export interface Primitive {
  kind: PrimitiveKind;
  box: Box;
  /** How sure the recognizer is, 0 to 1. */
  confidence: number;
  /** The next best kinds, best first. */
  alternatives: { kind: PrimitiveKind; score: number }[];
  /** The strokes it was made of (empty for palette shapes). */
  strokeIds: string[];
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** 1 inside [low, high], falling linearly to 0 at `margin` outside it. */
function within(value: number, low: number, high: number, margin: number): number {
  if (value >= low && value <= high) return 1;
  const off = value < low ? low - value : value - high;
  return clamp(1 - off / margin);
}

const mean = (values: readonly number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/** Do two segments cross (somewhere other than their ends)? */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** The geometry opinion: a score from 0 to 1 for each kind. */
export function geometryScores(
  features: GlyphFeatures,
  strokes: readonly (readonly Point[])[],
): Record<PrimitiveKind, number> {
  const { closedness, circleFit, aspect, segments, angles, straightness, directions, wiggles } =
    features;
  // A line does not go up and down; a zigzag does, many times, however flat it is.
  const wavy = within(wiggles, 3, 200, 2);
  const closed = within(closedness, 0, 0.12, 0.2);
  const open = 1 - closed;
  const allStraight = straightness.length > 0 && straightness.every((value) => value > 0.92);
  const rightAngles = angles.length
    ? within(mean(angles.map((angle) => Math.abs(angle - 90))), 0, 25, 30)
    : 0;
  const sharp = angles.length ? within(mean(angles), 0, 100, 40) : 0;
  const one = features.strokes === 1 ? 1 : 0;

  const xScore = (() => {
    if (features.strokes !== 2 || !allStraight) return 0;
    const [a, b] = strokes;
    const ok = crosses(a![0]!, a![a!.length - 1]!, b![0]!, b![b!.length - 1]!);
    return ok ? 1 : 0.2;
  })();

  const hamburgerScore = (() => {
    if (features.strokes !== 3 || !allStraight) return 0;
    const flat = directions.every((direction) => direction < 15);
    const middles = strokes.map((stroke) => boundsOf(stroke)).map((box) => box.y + box.height / 2);
    const sorted = [...middles].sort((p, q) => p - q);
    const gaps = [sorted[1]! - sorted[0]!, sorted[2]! - sorted[1]!];
    const even = gaps[0]! > 0 && gaps[1]! > 0 ? Math.min(...gaps) / Math.max(...gaps) : 0;
    return flat ? clamp(0.4 + 0.6 * even) : 0.1;
  })();

  const rectangleFromSides =
    features.strokes === 4 && allStraight ? closed * within(segments, 4, 4, 2) : 0;

  return {
    line: one * within(straightness[0] ?? 0, 0.95, 1, 0.15) * (1 - wavy),
    rectangle: Math.max(
      one * closed * within(segments, 4, 4, 2) * (0.5 + 0.5 * rightAngles),
      rectangleFromSides,
    ),
    triangle: closed * within(segments, 3, 3, 1.5) * (features.strokes <= 3 ? 1 : 0.5),
    circle: closed * within(circleFit, 0, 0.1, 0.25) * (features.strokes <= 2 ? 1 : 0.5),
    x: xScore,
    zigzag:
      one *
      open *
      within(aspect, 1.5, 100, 1.5) *
      Math.max(within(segments, 4, 60, 3) * sharp, wavy),
    check: one * open * within(segments, 2, 2, 1) * within(mean(angles), 30, 120, 30),
    hamburger: hamburgerScore,
  };
}

export interface Recognizer {
  recognize(glyph: Glyph): Primitive;
  /** Same, from bare strokes (the template recorder and tests use it). */
  recognizeStrokes(strokes: readonly (readonly Point[])[], strokeIds?: string[]): Primitive;
}

/** A recognizer with the given templates (the program's own ones by default). */
export function createRecognizer(templates: readonly Template[] = defaultTemplates()): Recognizer {
  const recognizeStrokes = (strokes: readonly (readonly Point[])[], strokeIds: string[] = []) => {
    const all = strokes.flat();
    const box = boundsOf(all);
    const cloud = toCloud(strokes);

    const dollar = Object.fromEntries(primitiveKinds.map((kind) => [kind, 0])) as Record<
      PrimitiveKind,
      number
    >;
    for (const template of templates) {
      const score = cloudScore(greedyCloudMatch(cloud, template.cloud));
      dollar[template.kind] = Math.max(dollar[template.kind], score);
    }
    const bestDollar = Math.max(...Object.values(dollar)) || 1;
    const geometry = geometryScores(glyphFeatures(strokes), strokes);

    const ranked = primitiveKinds
      .map((kind) => ({ kind, score: 0.55 * (dollar[kind] / bestDollar) + 0.45 * geometry[kind] }))
      .sort((a, b) => b.score - a.score);
    const [best, second, third] = ranked;
    const margin = clamp((best!.score - (second?.score ?? 0)) / 0.25);
    const round = (value: number) => Math.round(value * 100) / 100;
    return {
      kind: best!.kind,
      box,
      confidence: round(clamp(best!.score * (0.6 + 0.4 * margin))),
      alternatives: [second, third]
        .filter((item): item is { kind: PrimitiveKind; score: number } => Boolean(item))
        .map((item) => ({ kind: item.kind, score: round(item.score) })),
      strokeIds,
    };
  };

  return {
    recognizeStrokes,
    recognize: (glyph) =>
      recognizeStrokes(
        glyph.strokes.map((stroke) => stroke.points.map(([x, y]) => ({ x, y }))),
        glyph.strokes.map((stroke) => stroke.id),
      ),
  };
}
