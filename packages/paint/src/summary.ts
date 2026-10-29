import type { BrushStyle } from './brushes.js';
import { rgba } from './color.js';
import type { LineKind, ShapeKind } from './shapes.js';
import type { Paint, PaintOp, Point } from './types.js';

/** What one action put on the painting, for the words that describe it to screen readers. */
export type PaintAction =
  | { tool: 'brush'; style: BrushStyle; color: string }
  | { tool: 'line'; kind: LineKind; color: string }
  | { tool: 'shape'; kind: ShapeKind; color: string; filled: boolean }
  | { tool: 'fill'; color: string }
  | { tool: 'burst'; color: string }
  | { tool: 'text'; text: string; color: string }
  | { tool: 'particles'; color: string }
  | { tool: 'picture' }
  | { tool: 'drawing'; name: string; color: string }
  | { tool: 'erase' };

/** What is on a painting, counted from its actions. */
export interface PaintSummary {
  strokes: number;
  lines: number;
  shapes: Partial<Record<ShapeKind, number>>;
  fills: number;
  bursts: number;
  swarms: number;
  pictures: number;
  erased: number;
  texts: string[];
  /** The colours used, most used first. */
  colors: string[];
}

export function summarize(actions: readonly PaintAction[]): PaintSummary {
  const summary: PaintSummary = {
    strokes: 0,
    lines: 0,
    shapes: {},
    fills: 0,
    bursts: 0,
    swarms: 0,
    pictures: 0,
    erased: 0,
    texts: [],
    colors: [],
  };
  const colourUse = new Map<string, number>();
  for (const action of actions) {
    if ('color' in action) colourUse.set(action.color, (colourUse.get(action.color) ?? 0) + 1);
    switch (action.tool) {
      case 'brush':
        summary.strokes += 1;
        break;
      case 'line':
        summary.lines += 1;
        break;
      case 'shape':
        summary.shapes[action.kind] = (summary.shapes[action.kind] ?? 0) + 1;
        break;
      case 'fill':
        summary.fills += 1;
        break;
      case 'burst':
        summary.bursts += 1;
        break;
      case 'particles':
        summary.swarms += 1;
        break;
      case 'text':
        summary.texts.push(action.text);
        break;
      case 'picture':
        summary.pictures += 1;
        break;
      case 'erase':
        summary.erased += 1;
        break;
    }
  }
  summary.colors = [...colourUse.entries()].sort((a, b) => b[1] - a[1]).map(([color]) => color);
  return summary;
}

/** The letters of the text tool: four times its size, so text reads on a picture for the web. */
export function textSize(size: number): number {
  return Math.max(16, Math.round(size * 4));
}

/** Text placed with its top left corner at `point`. */
export function textOps(
  point: Point,
  text: string,
  { color, size, opacity }: Paint,
  font: string,
): PaintOp[] {
  const words = text.trim();
  if (!words) return [];
  return [
    {
      kind: 'text',
      x: point.x,
      y: point.y,
      text: words,
      size: textSize(size),
      color: rgba(color, opacity),
      font,
    },
  ];
}
