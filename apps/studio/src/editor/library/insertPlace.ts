import { type BlockRegistry, newBlock } from '@ssb/blocks';
import { type Block, findBlock, type Page, walk } from '@ssb/schema';

import type { Place } from '../move/moves';

/**
 * Where a new block of `type` goes: inside the selected block (at its end) when it may hold it;
 * otherwise right after the selected block, or after the nearest of its parents whose parent
 * accepts it; without a selection at the end of the page, before the footer. A menu always goes
 * first on the page, where it becomes the header. Null when the block fits nowhere.
 */
export function insertPlace(
  page: Page,
  registry: BlockRegistry,
  type: string,
  selectedId: string | null,
): Place | null {
  if (type === 'navigation' && registry.canContain(page.root.type, type)) {
    return { parentId: page.root.id, index: 0 };
  }
  const selected = selectedId ? findBlock(page, selectedId) : undefined;
  if (selected) {
    if (registry.canContain(selected.block.type, type)) {
      return { parentId: selected.block.id, index: selected.block.children.length };
    }
    // Climb up: after the selected block, or after the parent that contains it, and so on.
    const chain = [...selected.ancestors, selected.block];
    for (let at = chain.length - 1; at > 0; at -= 1) {
      const parent = chain[at - 1]!;
      const child = chain[at]!;
      if (registry.canContain(parent.type, type)) {
        return { parentId: parent.id, index: parent.children.indexOf(child) + 1 };
      }
    }
  }

  const root = page.root;
  if (registry.canContain(root.type, type)) {
    // Footers stay last.
    const firstFooter = root.children.findIndex((child) => child.type === 'footer');
    const index = type === 'footer' || firstFooter < 0 ? root.children.length : firstFooter;
    return { parentId: root.id, index };
  }

  let place: Place | null = null;
  walk(root, (block) => {
    if (place) return false;
    if (registry.canContain(block.type, type)) {
      place = { parentId: block.id, index: block.children.length };
      return false;
    }
    return undefined;
  });
  return place;
}

/**
 * A new block, ready to be useful: a section starts with a heading, columns start with two
 * columns that each hold a text. Other blocks get the defaults of their definition.
 */
export function starterBlock(type: string): Block {
  switch (type) {
    case 'section':
      return newBlock('section', { children: [newBlock('heading', { props: { level: 2 } })] });
    case 'columns':
      return newBlock('columns', {
        children: [
          newBlock('column', { children: [newBlock('text')] }),
          newBlock('column', { children: [newBlock('text')] }),
        ],
      });
    default:
      return newBlock(type);
  }
}

/** Block types offered in the library: everything people add themselves (not the page or a lone column). */
export function libraryTypes(registry: BlockRegistry): string[] {
  return registry
    .all()
    .map((definition) => definition.type)
    .filter((type) => type !== 'page' && type !== 'column');
}
