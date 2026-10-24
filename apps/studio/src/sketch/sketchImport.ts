import { replaceOperations } from '@ssb/sketch';
import { type Block, walk } from '@ssb/schema';

import { useEditorStore } from '../editor/editorStore';

/** How many blocks were read from the sketch (not the sections and columns around them). */
export function sketchBlockCount(blocks: readonly Block[]): number {
  let count = 0;
  for (const block of blocks) {
    walk(block, (child) => {
      if (child.meta?.source === 'sketch') count += 1;
    });
  }
  return count;
}

/**
 * Puts the page built from a sketch in place of the page's blocks, as one step that "undo" takes
 * back. False when no page is open.
 */
export function applySketchPage(blocks: Block[], label: string): boolean {
  const { page, apply } = useEditorStore.getState();
  if (!page) return false;
  apply(replaceOperations(page, blocks), label);
  return true;
}
