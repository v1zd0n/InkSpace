import { seeded } from '../../art/landscape/random';
import type { SiteConcept, SitePattern } from '../assistant/siteParts';

/**
 * The plan of a site, as the snail sketches it on paper while it writes the words: a wobbly box
 * for each part of the home page with a note of what will be in it. Only geometry here, the same
 * every time for the same site.
 */

/** The sheet is this wide; its height follows the plan. */
export const sheetWidth = 1000;
const margin = 48;
const gap = 22;

/** How tall each kind of part is on the sheet. */
export const partHeights: Readonly<Record<SitePattern, number>> = {
  hero: 400,
  band: 58,
  story: 190,
  services: 190,
  steps: 150,
  numbers: 110,
  quote: 120,
  menu: 190,
  schedule: 170,
  faq: 150,
  team: 180,
  cta: 120,
  contact: 180,
};

export interface BlueprintPart {
  key: string;
  pattern: SitePattern;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The outline and the notes inside, as paths drawn one after another. */
  lines: string[];
}

export interface Blueprint {
  height: number;
  parts: BlueprintPart[];
}

const f = (value: number) => value.toFixed(1);

/** A straight line as a hand draws it: it bows a little and misses its end. */
export function wobblyLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  random: () => number,
): string {
  const off = () => (random() - 0.5) * 7;
  return `M${f(x1 + off())} ${f(y1 + off())}Q${f((x1 + x2) / 2 + off() * 1.6)} ${f((y1 + y2) / 2 + off() * 1.6)} ${f(x2 + off())} ${f(y2 + off())}`;
}

/** A box drawn by hand in one go, past its corner at the end. */
export function wobblyRect(
  x: number,
  y: number,
  width: number,
  height: number,
  random: () => number,
): string {
  const off = () => (random() - 0.5) * 6;
  const [l, t, r, b] = [x, y, x + width, y + height];
  return (
    `M${f(l + off())} ${f(t + off())}` +
    `Q${f((l + r) / 2)} ${f(t + off())} ${f(r + off())} ${f(t + off())}` +
    `Q${f(r + off())} ${f((t + b) / 2)} ${f(r + off())} ${f(b + off())}` +
    `Q${f((l + r) / 2)} ${f(b + off())} ${f(l + off())} ${f(b + off())}` +
    `Q${f(l + off())} ${f((t + b) / 2)} ${f(l + off())} ${f(t - 5 + off())}`
  );
}

/** What is noted inside each kind of part. */
function notes(
  pattern: SitePattern,
  x: number,
  y: number,
  width: number,
  height: number,
  random: () => number,
): string[] {
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    wobblyLine(x1, y1, x2, y2, random);
  const box = (bx: number, by: number, w: number, h: number) => wobblyRect(bx, by, w, h, random);
  const words = (wx: number, wy: number, w: number, rows: number) =>
    Array.from({ length: rows }, (_, row) =>
      line(wx, wy + row * 24, wx + w * (row === rows - 1 ? 0.6 : 1), wy + row * 24),
    );
  const picture = (px: number, py: number, w: number, h: number) => [
    box(px, py, w, h),
    line(px, py, px + w, py + h),
    line(px + w, py, px, py + h),
  ];
  const cards = (count: number, inner: (cx: number, cy: number, w: number) => string[]) => {
    const w = (width - 60 - (count - 1) * 24) / count;
    return Array.from({ length: count }, (_, index) => {
      const cx = x + 30 + index * (w + 24);
      return [box(cx, y + 44, w, height - 64), ...inner(cx, y + 44, w)];
    }).flat();
  };
  switch (pattern) {
    case 'hero':
      return [];
    case 'band':
      return Array.from({ length: 5 }, (_, index) => {
        const bx = x + 60 + index * ((width - 160) / 4);
        return line(bx, y + height / 2, bx + 90, y + height / 2);
      });
    case 'story':
      return [
        ...words(x + 30, y + 62, width * 0.5, 4),
        ...picture(x + width * 0.64, y + 30, width * 0.3, height - 60),
      ];
    case 'services':
    case 'team':
      return cards(3, (cx, cy, w) => [
        wobblyRect(cx + w / 2 - 18, cy + 16, 36, 36, random),
        line(cx + 24, cy + 76, cx + w - 24, cy + 76),
        line(cx + 24, cy + 98, cx + w - 60, cy + 98),
      ]);
    case 'steps':
    case 'schedule':
      return cards(3, (cx, cy, w) => [
        line(cx + 20, cy + 26, cx + w * 0.5, cy + 26),
        line(cx + 20, cy + 54, cx + w - 24, cy + 54),
      ]);
    case 'numbers':
      return Array.from({ length: 3 }, (_, index) => {
        const nx = x + width * (0.16 + index * 0.28);
        return [box(nx, y + 24, 74, 42), line(nx - 10, y + 84, nx + 90, y + 84)];
      }).flat();
    case 'quote':
      return [
        ...words(x + width * 0.2, y + 44, width * 0.6, 2),
        line(x + width * 0.42, y + 96, x + width * 0.58, y + 96),
      ];
    case 'menu':
      return [
        box(x + 60, y + 34, width - 120, height - 56),
        ...words(x + 100, y + 66, width - 260, 4),
      ];
    case 'faq':
      return Array.from({ length: 3 }, (_, index) => [
        line(x + 60, y + 62 + index * 30, x + width - 160, y + 62 + index * 30),
        line(x + width - 96, y + 56 + index * 30, x + width - 80, y + 68 + index * 30),
      ]).flat();
    case 'cta':
      return [
        line(x + width * 0.28, y + 42, x + width * 0.72, y + 42),
        box(x + width * 0.4, y + 64, width * 0.2, 36),
      ];
    default:
      // The contact: an envelope beside a form.
      return [
        box(x + 60, y + 52, 150, 96),
        `M${f(x + 60)} ${f(y + 54)}L${f(x + 135)} ${f(y + 108)}L${f(x + 210)} ${f(y + 54)}`,
        ...[0, 1].map((row) => box(x + 270, y + 46 + row * 40, width - 340, 28)),
        box(x + 270, y + 128, 130, 30),
      ];
  }
}

/** The plan of the home page of a site. */
export function blueprintOf(concept: SiteConcept): Blueprint {
  const random = seeded(concept.world.name);
  let y = margin;
  const width = sheetWidth - margin * 2;
  const parts = (concept.pages[0]?.sections ?? []).map(({ key, pattern }): BlueprintPart => {
    const height = partHeights[pattern];
    const part = {
      key,
      pattern,
      x: margin,
      y,
      width,
      height,
      lines: [
        wobblyRect(margin, y, width, height, random),
        ...notes(pattern, margin, y, width, height, random),
      ],
    };
    y += height + gap;
    return part;
  });
  return { height: y - gap + margin, parts };
}

/** How long drawing a part takes, and when each part starts, in ms. */
export const partMs = 720;
export const startOf = (index: number): number => 700 + index * partMs;
/** How long the whole plan takes, with a moment to look at it. */
export const sketchMs = (parts: number): number => startOf(parts) + 1300;

/** How many parts are written by now, as far as the progress tells (the rest is guessed slowly). */
export function writtenParts(parts: number, phase: string | undefined, seconds: number): number {
  if (phase === 'taste' || phase === 'build') return parts;
  if (phase !== 'words') return 0;
  return Math.min(parts - 1, Math.floor(seconds / 3.5));
}
