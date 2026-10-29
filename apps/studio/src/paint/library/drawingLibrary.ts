import { type DrawingPlace, type DrawingStyle, type Point, seededRandom } from '@ssb/paint';
import { svgPathProperties } from 'svg-path-properties';

import type { StrokeData } from '../drawings/drawingSchema';

/**
 * Drawing without the assistant: a thing people ask for ("нарисувай ракета") found by its words,
 * drawn from the lines of its icon (Lucide, ISC) in the style asked for. It answers offline, at
 * once and the same way every time – the mock assistant and the fallback when the assistant
 * cannot be reached use it.
 */

/** An icon's SVG elements, as Lucide keeps them (24 × 24). */
export interface IconData {
  name: string;
  size: number;
  node: [string, Record<string, string | number>][];
}

export interface LibraryThing {
  icon: IconData;
  bg: string;
  en: string;
  /** The beginnings of the words for it (Bulgarian words change their endings). */
  words: string[];
}

/** One line of an icon in its own units, and whether it closes. */
interface IconLine {
  points: Point[];
  closed: boolean;
}

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The thing a request names, by the longest word beginning that fits one of its words. */
export function findThing(things: readonly LibraryThing[], text: string): LibraryThing | null {
  let best: { thing: LibraryThing; length: number } | null = null;
  for (const word of words(text)) {
    for (const thing of things) {
      for (const stem of thing.words) {
        if (stem.length < 3 || !word.startsWith(stem)) continue;
        if (!best || stem.length > best.length) best = { thing, length: stem.length };
      }
    }
  }
  return best?.thing ?? null;
}

const number = (value: string | number | undefined) => Number(value ?? 0);

/** Points along a path, about one every `step` units, between 2 and 60 of them. */
function sampled(length: number, at: (distance: number) => Point, step = 1.2): Point[] {
  const count = Math.min(59, Math.max(1, Math.ceil(length / step)));
  return Array.from({ length: count + 1 }, (_, index) => at((length * index) / count));
}

function ellipseLine(cx: number, cy: number, rx: number, ry: number): IconLine {
  const count = Math.min(48, Math.max(12, Math.round(Math.PI * (rx + ry))));
  const points = Array.from({ length: count }, (_, index) => {
    const turn = (index / count) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(turn) * rx, y: cy + Math.sin(turn) * ry };
  });
  return { points, closed: true };
}

function pathLines(d: string): IconLine[] {
  // Every absolute move starts a line of its own, so no stroke jumps between them.
  return d
    .split(/(?=M)/)
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => {
      try {
        const path = new svgPathProperties(part);
        const length = path.getTotalLength();
        if (!Number.isFinite(length) || length <= 0) return [];
        const points = sampled(length, (distance) => {
          const { x, y } = path.getPointAtLength(distance);
          return { x, y };
        });
        const first = points[0]!;
        const last = points[points.length - 1]!;
        const closed = /z\s*$/i.test(part) || Math.hypot(last.x - first.x, last.y - first.y) < 0.5;
        return [{ points, closed }];
      } catch {
        return [];
      }
    });
}

/** The lines an icon is made of, in its order (the order it was drawn in). */
export function iconLines(icon: IconData): IconLine[] {
  return icon.node.flatMap(([element, attributes]): IconLine[] => {
    switch (element) {
      case 'path':
        return pathLines(String(attributes.d ?? ''));
      case 'circle':
        return [
          ellipseLine(
            number(attributes.cx),
            number(attributes.cy),
            number(attributes.r),
            number(attributes.r),
          ),
        ];
      case 'ellipse':
        return [
          ellipseLine(
            number(attributes.cx),
            number(attributes.cy),
            number(attributes.rx),
            number(attributes.ry),
          ),
        ];
      case 'line':
        return [
          {
            points: [
              { x: number(attributes.x1), y: number(attributes.y1) },
              { x: number(attributes.x2), y: number(attributes.y2) },
            ],
            closed: false,
          },
        ];
      case 'rect': {
        const x = number(attributes.x);
        const y = number(attributes.y);
        const width = number(attributes.width);
        const height = number(attributes.height);
        const r = Math.min(number(attributes.rx), width / 2, height / 2);
        if (r <= 0) {
          return [
            {
              points: [
                { x, y },
                { x: x + width, y },
                { x: x + width, y: y + height },
                { x, y: y + height },
              ],
              closed: true,
            },
          ];
        }
        return pathLines(
          `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`,
        );
      }
      case 'polyline':
      case 'polygon': {
        const values = String(attributes.points ?? '')
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        const points: Point[] = [];
        for (let index = 0; index + 1 < values.length; index += 2) {
          points.push({ x: values[index]!, y: values[index + 1]! });
        }
        return points.length > 1 ? [{ points, closed: element === 'polygon' }] : [];
      }
      default:
        return [];
    }
  });
}

/** Light, friendly colours for what an illustration fills. */
const fills = ['#ffd166', '#ff8fab', '#8ecae6', '#b5e48c', '#ffb4a2', '#cdb4db'];

/** The brush a style described in words asks for. */
export function brushForWords(text: string): StrokeData['brush'] {
  const said = text.toLowerCase();
  if (/неон|neon|свет/.test(said)) return 'neon';
  if (/спрей|графит|spray|graffiti/.test(said)) return 'spray';
  if (/маркер|флумастер|marker|felt/.test(said)) return 'marker';
  if (/калиграф|туш|перо|calligraph|ink/.test(said)) return 'calligraphy';
  if (/молив|пастел|креда|въглен|pencil|crayon|pastel|chalk|charcoal/.test(said)) return 'pencil';
  if (/химикал|линии|pen\b/.test(said)) return 'pen';
  return 'brush';
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The strokes of an icon in a style, on the 0–100 grid of a drawing: a pencil sketch with a hand's
 * small wobble, a clean pen outline, an illustration with its closed parts filled, or a style
 * described in words with the brush those words ask for.
 */
export function iconStrokes(icon: IconData, style: DrawingStyle, seed = 1): StrokeData[] {
  const random = seededRandom(seed);
  const scale = 88 / icon.size;
  const grid = (value: number) => 6 + value * scale;
  const custom = style.kind === 'custom' ? brushForWords(style.description ?? '') : null;
  let filled = 0;
  return iconLines(icon).map((line) => {
    const wobble = style.kind === 'sketch' ? 0.6 : style.kind === 'custom' ? 0.3 : 0;
    const points = line.points
      .map(
        (point) =>
          `${round(grid(point.x) + (random() - 0.5) * wobble * 2)},${round(grid(point.y) + (random() - 0.5) * wobble * 2)}`,
      )
      .join(' ');
    const closed = line.closed ? { closed: true } : {};
    switch (style.kind) {
      case 'sketch':
        return { points, brush: 'pencil', color: '#3b3530', width: 1.6, ...closed };
      case 'outline':
        return { points, brush: 'pen', color: '#2a2522', width: 1.8, ...closed };
      case 'custom': {
        const fill = line.closed ? { fill: fills[filled++ % fills.length]! } : {};
        return {
          points,
          brush: custom ?? 'brush',
          color: '#2a2522',
          width: 2.4,
          ...closed,
          ...fill,
        };
      }
      case 'illustration':
      default: {
        const fill = line.closed ? { fill: fills[filled++ % fills.length]! } : {};
        return { points, brush: 'brush', color: '#2a2522', width: 2.2, ...closed, ...fill };
      }
    }
  });
}

/** Words of a request that say where and how big, not how it looks. */
const placeAndSize =
  /\s*(?<!\p{L})(?:горе|долу|отгоре|отдолу|вляво|вдясно|отляво|отдясно|наляво|надясно|в средата|по средата|в центъра|голям\p{L}*|малк\p{L}*|мъничк\p{L}*|огромн\p{L}*|top|bottom|left|right|middle|centre|center|on the|at the|big|small|large|little|tiny|huge)(?!\p{L})/giu;

/** The style a request asks for in words; an illustration when it names none. */
export function styleFromWords(text: string): DrawingStyle {
  const said = text.toLowerCase();
  const own = /(?:в стил|като|стил на|in the style of|like a|style)\s+(.+)$/u.exec(said);
  const description = own?.[1]?.replace(placeAndSize, ' ').replace(/\s+/g, ' ').trim();
  if (description) return { kind: 'custom', description: description.slice(0, 200) };
  if (/скиц|sketch/.test(said)) return { kind: 'sketch' };
  if (/контур|outline|линии|line art/.test(said)) return { kind: 'outline' };
  return { kind: 'illustration' };
}

/** Where a request asks for the drawing, in words; the middle when it names no place. */
export function placeFromWords(text: string): DrawingPlace {
  const said = text.toLowerCase();
  const top = /горе|отгоре|top|above/.test(said);
  const bottom = /долу|отдолу|bottom|below/.test(said);
  const left = /ляво|left/.test(said);
  const right = /дясно|right/.test(said);
  const row = top ? 'top' : bottom ? 'bottom' : '';
  const column = left ? 'left' : right ? 'right' : '';
  if (row && column) return `${row}-${column}` as DrawingPlace;
  return (row || column || 'center') as DrawingPlace;
}

/** How big a request asks for the drawing, as a share of the painting's smaller side. */
export function sizeFromWords(text: string): number {
  const said = text.toLowerCase();
  if (/огром|много голям|huge|very big/.test(said)) return 0.6;
  if (/голям|big|large/.test(said)) return 0.48;
  if (/мъничк|много малк|tiny/.test(said)) return 0.14;
  if (/малк|small|little/.test(said)) return 0.22;
  return 0.35;
}

/** A drawing the library knows for a request, in the style it asks for; null for none. */
export async function libraryDrawing(
  text: string,
  language: string,
): Promise<{
  name: string;
  style: DrawingStyle;
  place: DrawingPlace;
  size: number;
  strokes: StrokeData[];
} | null> {
  const { libraryThings } = await import('./libraryIcons');
  const thing = findThing(libraryThings, text);
  if (!thing) return null;
  const style = styleFromWords(text);
  return {
    name: language.startsWith('en') ? thing.en : thing.bg,
    style,
    place: placeFromWords(text),
    size: sizeFromWords(text),
    strokes: iconStrokes(thing.icon, style, text.length + 7),
  };
}
