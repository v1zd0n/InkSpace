import type { Block, Operation, Page } from '@ssb/schema';

/** The width the site is painted at: the desktop view of the editor. */
export const siteCanvasWidth = 1280;

/** A section of the page as a band of the painting: its id, top and height in pixels. */
export interface SectionBand {
  id: string;
  top: number;
  height: number;
  /** Where it starts from the left, and how wide it is (where it was measured). */
  left?: number;
  width?: number;
}

/** A part of the painting that belongs to no section (the menu, the footer, gaps). */
export interface Gap {
  top: number;
  height: number;
}

/** The page as the background of the painting: the same page, without the drawings on it. */
export function withoutDrawings(page: Page): Page {
  const strip = (block: Block): Block => {
    const props =
      block.type === 'section' && 'drawing' in block.props
        ? Object.fromEntries(Object.entries(block.props).filter(([key]) => key !== 'drawing'))
        : block.props;
    return { ...block, props, children: block.children.map(strip) };
  };
  return { ...page, root: strip(page.root) };
}

/** The sections at the top level of the page, which can carry a drawing. */
export function drawableSections(page: Page): Block[] {
  return page.root.children.filter((block) => block.type === 'section');
}

/** What a section is called: its own name, else its first heading, else nothing. */
export function sectionTitle(section: Block): string | null {
  if (section.meta?.name?.trim()) return section.meta.name.trim();
  const queue = [...section.children];
  while (queue.length) {
    const block = queue.shift()!;
    if (block.type === 'heading' && typeof block.props.text === 'string' && block.props.text.trim())
      return block.props.text.trim();
    queue.push(...block.children);
  }
  return null;
}

/** The band a point of the painting lies in, if any. */
export function bandAt(bands: readonly SectionBand[], y: number): SectionBand | null {
  return bands.find((band) => y >= band.top && y < band.top + band.height) ?? null;
}

/** Whole pixels, kept within the painting, in reading order. */
export function cleanBands(bands: readonly SectionBand[], height: number): SectionBand[] {
  return bands
    .map((band) => {
      const top = Math.max(0, Math.round(band.top));
      const bottom = Math.min(height, Math.round(band.top + band.height));
      return { id: band.id, top, height: Math.max(0, bottom - top) };
    })
    .filter((band) => band.height > 0)
    .sort((a, b) => a.top - b.top);
}

/** The parts of the painting outside every section: what is drawn there is not kept. */
export function gapsBetween(bands: readonly SectionBand[], height: number): Gap[] {
  const gaps: Gap[] = [];
  let at = 0;
  for (const band of [...bands].sort((a, b) => a.top - b.top)) {
    if (band.top > at) gaps.push({ top: at, height: band.top - at });
    at = Math.max(at, band.top + band.height);
  }
  if (at < height) gaps.push({ top: at, height: height - at });
  return gaps;
}

/** Whether nothing at all is painted in the pixels (every alpha is 0). */
export function isBlank(data: ArrayLike<number>): boolean {
  for (let index = 3; index < data.length; index += 4) if (data[index] !== 0) return false;
  return true;
}

/** A short fingerprint of pixels, to know whether a section's drawing changed. */
export function pixelSignature(data: ArrayLike<number>): string {
  let hash = 2166136261;
  // Every 7th byte is enough to notice a stroke; the length tells sizes apart.
  for (let index = 0; index < data.length; index += 7) {
    hash ^= data[index]!;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${data.length}:${hash.toString(36)}`;
}

/** What happened to the drawing of one section when the painting is kept. */
export type SectionChange =
  { id: string; kind: 'set'; url: string } | { id: string; kind: 'remove' };

/** The operations that put the new drawings on the sections, as one step. */
export function drawingOperations(changes: readonly SectionChange[]): Operation[] {
  return changes.map((change) => ({
    type: 'updateProps' as const,
    id: change.id,
    patch: { drawing: change.kind === 'set' ? change.url : null },
  }));
}
