import { type Operation, type Page, findBlock, walk } from '@ssb/schema';
import { create } from 'zustand';

export interface SelectionScope {
  pageId: string;
  id: string;
  fingerprint: string;
}
export const useSelectionScope = create<{
  target: SelectionScope | null;
  setTarget(target: SelectionScope | null): void;
}>((set) => ({ target: null, setTarget: (target) => set({ target }) }));
export function selectionScope(page: Page, id: string): SelectionScope | null {
  const block = findBlock(page, id)?.block;
  return block ? { pageId: page.id, id, fingerprint: JSON.stringify(block) } : null;
}
/** The model's words cannot expand its permission beyond the chosen subtree. */
export function scopedOperations(
  page: Page,
  scope: SelectionScope,
  ops: readonly Operation[],
): boolean {
  const target = findBlock(page, scope.id)?.block;
  if (!target || page.id !== scope.pageId || JSON.stringify(target) !== scope.fingerprint)
    return false;
  const allowed = new Set<string>();
  walk(target, (block) => {
    allowed.add(block.id);
  });
  return ops.every((op) => {
    if (op.type === 'insert') {
      if (!allowed.has(op.parentId)) return false;
      walk(op.block, (block) => {
        allowed.add(block.id);
      });
      return true;
    }
    if (op.type === 'move')
      return allowed.has(op.id) && op.id !== scope.id && allowed.has(op.newParentId);
    return 'id' in op && allowed.has(op.id);
  });
}
