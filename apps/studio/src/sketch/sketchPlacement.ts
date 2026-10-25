import type { BlockRegistry } from '@ssb/blocks';
import { type Block, findBlock, type Operation, type Page } from '@ssb/schema';
import type { Sketch } from '@ssb/sketch';

/** Where a block is on the site, in pixels from the top of the page (as wide as the sketch). */
export interface PlacedBox {
  top: number;
  height: number;
}

/** From where to where the drawing goes down the page; null when nothing is drawn. */
export function drawnExtent(sketch: Sketch): { top: number; bottom: number } | null {
  let top = Infinity;
  let bottom = -Infinity;
  for (const stroke of sketch.strokes) {
    for (const [, y] of stroke.points) {
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  for (const shape of sketch.shapes) {
    top = Math.min(top, shape.y);
    bottom = Math.max(bottom, shape.y + shape.height);
  }
  return Number.isFinite(top) ? { top, bottom } : null;
}

/** A drawing this close to the edge of a section still counts as drawn inside it. */
const edgeSlack = 12;

const middle = (box: PlacedBox) => box.top + box.height / 2;

export interface SketchPlacement {
  ops: Operation[];
  /** The blocks put on the page, in order. */
  ids: string[];
  /** The section the blocks went into, or null when they became parts of the page itself. */
  hostId: string | null;
}

/**
 * Where the blocks read from a sketch go on the page: where they were drawn. A drawing inside a
 * section adds its blocks to that section, among its blocks by height (when the section may hold
 * them all); anywhere else it becomes new sections of the page between the ones above and below
 * it. A drawn menu goes first and a drawn footer last, as on every page.
 */
export function sketchPlacement(
  page: Page,
  registry: Pick<BlockRegistry, 'canContain'>,
  blocks: readonly Block[],
  drawn: { top: number; bottom: number },
  boxes: ReadonlyMap<string, PlacedBox>,
): SketchPlacement {
  const root = page.root;
  const menus = blocks.filter((block) => block.type === 'navigation');
  const footers = blocks.filter((block) => block.type === 'footer');
  const rest = blocks.filter((block) => !menus.includes(block) && !footers.includes(block));
  const ops: Operation[] = [];
  const ids: string[] = [];
  const insert = (parentId: string, index: number, block: Block) => {
    ops.push({ type: 'insert', parentId, index, block });
    ids.push(block.id);
  };

  const host = root.children.find((child) => {
    const box = boxes.get(child.id);
    return (
      child.type === 'section' &&
      box !== undefined &&
      drawn.top >= box.top - edgeSlack &&
      drawn.bottom <= box.top + box.height + edgeSlack
    );
  });
  const pieces = rest.flatMap((block) => (block.type === 'section' ? block.children : [block]));
  const intoHost =
    host !== undefined &&
    pieces.length > 0 &&
    pieces.every((piece) => registry.canContain(host.type, piece.type));

  let addedToRoot = 0;
  if (intoHost) {
    const below = host.children.findIndex((child) => {
      const box = boxes.get(child.id);
      return box !== undefined && middle(box) >= drawn.top;
    });
    const index = below === -1 ? host.children.length : below;
    pieces.forEach((piece, offset) => insert(host.id, index + offset, piece));
  } else if (rest.length) {
    const centre = (drawn.top + drawn.bottom) / 2;
    const below = root.children.findIndex((child) => {
      const box = boxes.get(child.id);
      return box !== undefined && middle(box) >= centre;
    });
    // Never above the menu at the top, never under the footer at the bottom.
    const leadingMenus = root.children.findIndex((child) => child.type !== 'navigation');
    const firstFooter = root.children.findIndex((child) => child.type === 'footer');
    let index = below === -1 ? root.children.length : below;
    index = Math.max(index, leadingMenus === -1 ? root.children.length : leadingMenus);
    if (firstFooter !== -1) index = Math.min(index, firstFooter);
    rest.forEach((block, offset) => insert(root.id, index + offset, block));
    addedToRoot = rest.length;
  }
  footers.forEach((block, offset) =>
    insert(root.id, root.children.length + addedToRoot + offset, block),
  );
  menus.forEach((block, offset) => insert(root.id, offset, block));
  return { ops, ids, hostId: intoHost ? host.id : null };
}

/**
 * Where the first ready-made shape goes on the site: under the selected block (or the nearest of
 * its parents that was measured), so it becomes blocks right after it; else under the whole page.
 */
export function shapeAnchor(
  page: Page,
  selectedId: string | null,
  boxes: ReadonlyMap<string, PlacedBox>,
  pageHeight: number,
): number {
  const found = selectedId ? findBlock(page, selectedId) : undefined;
  if (found) {
    for (const block of [found.block, ...[...found.ancestors].reverse()]) {
      const box = boxes.get(block.id);
      if (box) return box.top + box.height;
    }
  }
  return pageHeight;
}
