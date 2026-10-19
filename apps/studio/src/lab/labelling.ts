import type { ExpectedBlock, PageItem, PrimitiveKind, ShapeItem } from '@ssb/sketch';

import type { SessionFile } from './collection';

/** A drawing to check: a shape or a page, from one of the loaded files. */
export type LabelItem = { kind: 'shape'; item: ShapeItem } | { kind: 'page'; item: PageItem };

/** What the person labelling decided about one drawing. */
export type Label =
  | { remove: true }
  | { remove?: false; shape: PrimitiveKind }
  | { remove?: false; expected: ExpectedBlock[] };

/** Every drawing of the loaded files, shapes first, each id once (the first file wins). */
export function labelItems(files: readonly SessionFile[]): LabelItem[] {
  const seen = new Set<string>();
  const items: LabelItem[] = [];
  for (const file of files) {
    for (const item of file.shapes as ShapeItem[]) {
      if (!seen.has(item.id)) items.push({ kind: 'shape', item });
      seen.add(item.id);
    }
  }
  for (const file of files) {
    for (const item of file.pages as PageItem[]) {
      if (!seen.has(item.id)) items.push({ kind: 'page', item });
      seen.add(item.id);
    }
  }
  return items;
}

/**
 * The labelled test set file: only drawings someone checked, with what they decided, without
 * the ones they removed.
 */
export function labelledFile(items: readonly LabelItem[], labels: Readonly<Record<string, Label>>) {
  const shapes: ShapeItem[] = [];
  const pages: PageItem[] = [];
  for (const entry of items) {
    const label = labels[entry.item.id];
    if (!label || label.remove) continue;
    if (entry.kind === 'shape' && 'shape' in label)
      shapes.push({ ...entry.item, kind: label.shape });
    if (entry.kind === 'page' && 'expected' in label)
      pages.push({ ...entry.item, expected: label.expected });
  }
  return { version: 1 as const, shapes, pages };
}
