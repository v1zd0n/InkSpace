import { type Block, walk } from '@ssb/schema';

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
