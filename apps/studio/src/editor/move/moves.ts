import type { BlockRegistry } from '@ssb/blocks';
import { type Block, checkOp, findBlock, type Operation, type Page, walk } from '@ssb/schema';

/** Where a dragged block lands relative to the block under the pointer. */
export type DropZone = 'before' | 'after' | 'inside';

/** A place for a block: its new parent and its index there, counted without the moved block. */
export interface Place {
  readonly parentId: string;
  readonly index: number;
}

/** Why a block cannot go to a place; the studio explains each one in words. */
export type MoveProblem =
  | { readonly code: 'same-place' }
  | { readonly code: 'inside-itself' }
  /** The new parent does not accept this type; `allowedParents` are the types that do. */
  | {
      readonly code: 'not-allowed';
      readonly type: string;
      readonly parentType: string;
      readonly allowedParents: readonly string[];
    }
  | { readonly code: 'cannot-move' };

export function moveOperation(id: string, place: Place): Operation {
  return { type: 'move', id, newParentId: place.parentId, index: place.index };
}

/** Where a block is now; null for the page itself, which never moves. */
export function currentPlace(page: Page, id: string): Place | null {
  const location = findBlock(page, id);
  return location?.parent ? { parentId: location.parent.id, index: location.index } : null;
}

/**
 * The drop zone at a point of a block's box: the top and bottom quarters mean before and after,
 * the middle means inside (when the block can hold the dragged one); otherwise the upper half
 * means before and the lower half after.
 */
export function zoneAt(offset: number, height: number, canHold: boolean): DropZone {
  const ratio = height > 0 ? offset / height : 0.5;
  if (canHold) return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
  return ratio < 0.5 ? 'before' : 'after';
}

/** The place a block lands when it is dropped before, after or inside another block. */
export function placeFor(
  page: Page,
  movingId: string,
  targetId: string,
  zone: DropZone,
): Place | null {
  const moving = findBlock(page, movingId);
  const target = findBlock(page, targetId);
  if (!moving?.parent || !target || movingId === targetId) return null;
  if (zone === 'inside') {
    const count = target.block.children.filter((child) => child.id !== movingId).length;
    return { parentId: targetId, index: count };
  }
  // Nothing goes before or after the page itself.
  if (!target.parent) return null;
  const siblings = target.parent.children.filter((child) => child.id !== movingId);
  const index = siblings.findIndex((child) => child.id === targetId);
  return { parentId: target.parent.id, index: zone === 'before' ? index : index + 1 };
}

/** Why a block cannot go to a place, or null when it can. */
export function moveProblem(
  page: Page,
  registry: BlockRegistry,
  movingId: string,
  place: Place,
): MoveProblem | null {
  const moving = findBlock(page, movingId);
  const parent = findBlock(page, place.parentId);
  if (!moving?.parent || !parent) return { code: 'cannot-move' };
  if (moving.parent.id === place.parentId && moving.index === place.index) {
    return { code: 'same-place' };
  }
  if (place.parentId === movingId || parent.ancestors.some((block) => block.id === movingId)) {
    return { code: 'inside-itself' };
  }
  if (!registry.canContain(parent.block.type, moving.block.type)) {
    return {
      code: 'not-allowed',
      type: moving.block.type,
      parentType: parent.block.type,
      allowedParents: registry.parentsOf(moving.block.type),
    };
  }
  return checkOp(page, moveOperation(movingId, place), registry) ? { code: 'cannot-move' } : null;
}

export type Step = 'up' | 'down' | 'out' | 'in';

/**
 * The place one keyboard step away (Alt + arrows): up and down among the siblings, out to just
 * after the parent, or in to the end of the previous sibling. Null when there is no such place;
 * whether the block may go there is up to moveProblem.
 */
export function stepPlace(page: Page, id: string, step: Step): Place | null {
  const location = findBlock(page, id);
  if (!location?.parent) return null;
  const { parent, index } = location;
  switch (step) {
    case 'up':
      return index > 0 ? { parentId: parent.id, index: index - 1 } : null;
    case 'down':
      return index < parent.children.length - 1 ? { parentId: parent.id, index: index + 1 } : null;
    case 'out': {
      const grand = findBlock(page, parent.id);
      return grand?.parent ? { parentId: grand.parent.id, index: grand.index + 1 } : null;
    }
    case 'in': {
      const previous = parent.children[index - 1];
      return previous ? { parentId: previous.id, index: previous.children.length } : null;
    }
  }
}

/** One container in the "Move to…" dialog, with every position the block may take in it. */
export interface PlaceGroup {
  readonly container: Block;
  /** Positions in order; `after` is the block it would follow (null: at the start). */
  readonly places: readonly { readonly place: Place; readonly after: Block | null }[];
}

/** Every place a block may move to, grouped by container in page order. */
export function validPlaces(page: Page, registry: BlockRegistry, movingId: string): PlaceGroup[] {
  const moving = findBlock(page, movingId);
  if (!moving?.parent) return [];
  const groups: PlaceGroup[] = [];
  walk(page.root, (block) => {
    // A block never goes inside itself, so its own subtree is skipped.
    if (block.id === movingId) return false;
    if (!registry.canContain(block.type, moving.block.type)) return;
    const children = block.children.filter((child) => child.id !== movingId);
    const places = [];
    for (let index = 0; index <= children.length; index += 1) {
      const place = { parentId: block.id, index };
      if (!moveProblem(page, registry, movingId, place)) {
        places.push({ place, after: children[index - 1] ?? null });
      }
    }
    if (places.length) groups.push({ container: block, places });
  });
  return groups;
}
