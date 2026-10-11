import { z } from 'zod';

import { type Block, blockIdSchema, blockMetaSchema, blockSchema } from './block.js';
import { breakpointSchema } from './breakpoints.js';
import type { Page } from './page.js';
import { stylePatchSchema } from './style.js';
import { allBlockIds, findBlock, type BlockLocation } from './tree.js';

// Same keys as blockMetaSchema, each also accepting null ("remove this value").
const metaPatchShape = Object.fromEntries(
  Object.entries(blockMetaSchema.shape).map(([key, value]) => [
    key,
    value.unwrap().nullable().optional(),
  ]),
);
const metaPatchSchema = z.strictObject(metaPatchShape) as unknown as z.ZodType<
  Record<string, unknown>
>;

const indexSchema = z.number().int().min(0);

/**
 * Every change to a page is one of these operations. In a `patch`, `null` removes a key; for
 * styles that means "use the inherited value again". `index` is the position in the target
 * parent after the operation.
 */
export const operationSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('insert'),
    parentId: blockIdSchema,
    index: indexSchema,
    block: blockSchema,
  }),
  z.strictObject({ type: z.literal('remove'), id: blockIdSchema }),
  z.strictObject({
    type: z.literal('move'),
    id: blockIdSchema,
    newParentId: blockIdSchema,
    index: indexSchema,
  }),
  z.strictObject({
    type: z.literal('updateProps'),
    id: blockIdSchema,
    patch: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({
    type: z.literal('updateStyle'),
    id: blockIdSchema,
    breakpoint: breakpointSchema,
    patch: stylePatchSchema,
  }),
  /** Editor-only data (layer name, recognizer confidence); visitors never see it. */
  z.strictObject({ type: z.literal('updateMeta'), id: blockIdSchema, patch: metaPatchSchema }),
]);
export type Operation = z.infer<typeof operationSchema>;
export type OperationType = Operation['type'];
export type OperationOf<T extends OperationType> = Extract<Operation, { type: T }>;

export type OperationErrorCode =
  | 'not_found'
  | 'duplicate_id'
  | 'cannot_remove_root'
  | 'cannot_move_root'
  | 'invalid_move'
  | 'index_out_of_range';

/** An operation that cannot be applied to the page. The page is left as it was. */
export class OperationError extends Error {
  readonly code: OperationErrorCode;
  readonly operation: Operation;

  constructor(code: OperationErrorCode, operation: Operation) {
    super(`Cannot apply ${operation.type}: ${code}`);
    this.name = 'OperationError';
    this.code = code;
    this.operation = operation;
  }
}

export interface ApplyResult {
  page: Page;
  /** The operation that undoes this one. */
  inverse: Operation;
}

function locate(page: Page, id: string, op: Operation): BlockLocation {
  const location = findBlock(page, id);
  if (!location) throw new OperationError('not_found', op);
  return location;
}

/** Copy of the tree with block `id` replaced by `update(block)`; untouched branches are shared. */
function replaceBlock(block: Block, id: string, update: (block: Block) => Block): Block {
  if (block.id === id) return update(block);
  let changed = false;
  const children = block.children.map((child) => {
    const next = replaceBlock(child, id, update);
    if (next !== child) changed = true;
    return next;
  });
  return changed ? { ...block, children } : block;
}

function withChildren(page: Page, parentId: string, change: (children: Block[]) => Block[]): Page {
  return {
    ...page,
    root: replaceBlock(page.root, parentId, (parent) => ({
      ...parent,
      children: change(parent.children),
    })),
  };
}

const insertAt = <T>(list: readonly T[], index: number, item: T): T[] => [
  ...list.slice(0, index),
  item,
  ...list.slice(index),
];
const removeAt = <T>(list: readonly T[], index: number): T[] => [
  ...list.slice(0, index),
  ...list.slice(index + 1),
];

/** Sets an own property, so even a key like "__proto__" stays plain data. */
function setOwn(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

/** Applies a patch (null removes a key) and returns the result with the patch that undoes it. */
function patchRecord(
  current: Readonly<Record<string, unknown>>,
  patch: Readonly<Record<string, unknown>>,
): { next: Record<string, unknown>; undo: Record<string, unknown> } {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(current)) setOwn(next, key, value);
  const undo: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    setOwn(undo, key, Object.hasOwn(current, key) ? current[key] : null);
    if (value === null) delete next[key];
    else setOwn(next, key, value);
  }
  return { next, undo };
}

function insert(page: Page, op: OperationOf<'insert'>): ApplyResult {
  const parent = locate(page, op.parentId, op).block;
  if (op.index > parent.children.length) throw new OperationError('index_out_of_range', op);

  const newIds = allBlockIds(op.block);
  const existing = new Set(allBlockIds(page.root));
  if (new Set(newIds).size !== newIds.length || newIds.some((id) => existing.has(id))) {
    throw new OperationError('duplicate_id', op);
  }

  return {
    page: withChildren(page, parent.id, (children) => insertAt(children, op.index, op.block)),
    inverse: { type: 'remove', id: op.block.id },
  };
}

function remove(page: Page, op: OperationOf<'remove'>): ApplyResult {
  if (op.id === page.root.id) throw new OperationError('cannot_remove_root', op);
  const { block, parent, index } = locate(page, op.id, op);
  const parentId = (parent ?? page.root).id;

  return {
    page: withChildren(page, parentId, (children) => removeAt(children, index)),
    inverse: { type: 'insert', parentId, index, block },
  };
}

function move(page: Page, op: OperationOf<'move'>): ApplyResult {
  if (op.id === page.root.id) throw new OperationError('cannot_move_root', op);
  const from = locate(page, op.id, op);
  const target = locate(page, op.newParentId, op);
  const fromParentId = (from.parent ?? page.root).id;

  // A block cannot go inside itself or inside one of its own children.
  if (op.newParentId === op.id || target.ancestors.some((block) => block.id === op.id)) {
    throw new OperationError('invalid_move', op);
  }
  const roomInTarget = target.block.children.length - (fromParentId === op.newParentId ? 1 : 0);
  if (op.index > roomInTarget) throw new OperationError('index_out_of_range', op);

  const without = withChildren(page, fromParentId, (children) => removeAt(children, from.index));
  return {
    page: withChildren(without, op.newParentId, (children) =>
      insertAt(children, op.index, from.block),
    ),
    inverse: { type: 'move', id: op.id, newParentId: fromParentId, index: from.index },
  };
}

function updateBlock(page: Page, id: string, update: (block: Block) => Block): Page {
  return { ...page, root: replaceBlock(page.root, id, update) };
}

function updateProps(page: Page, op: OperationOf<'updateProps'>): ApplyResult {
  const { block } = locate(page, op.id, op);
  const { next, undo } = patchRecord(block.props, op.patch);
  return {
    page: updateBlock(page, op.id, (current) => ({ ...current, props: next })),
    inverse: { type: 'updateProps', id: op.id, patch: undo },
  };
}

function updateStyle(page: Page, op: OperationOf<'updateStyle'>): ApplyResult {
  const { block } = locate(page, op.id, op);
  const { next, undo } = patchRecord(block.style[op.breakpoint] ?? {}, op.patch);

  // An empty breakpoint is never stored, so undo always gives back exactly the same page.
  const style: Record<string, unknown> = { ...block.style };
  if (Object.keys(next).length === 0) delete style[op.breakpoint];
  else style[op.breakpoint] = next;

  return {
    page: updateBlock(page, op.id, (current) => ({ ...current, style: style as Block['style'] })),
    inverse: { type: 'updateStyle', id: op.id, breakpoint: op.breakpoint, patch: undo },
  };
}

function updateMeta(page: Page, op: OperationOf<'updateMeta'>): ApplyResult {
  const { block } = locate(page, op.id, op);
  const { next, undo } = patchRecord(block.meta ?? {}, op.patch);

  const update = (current: Block): Block => {
    const updated: Block = { ...current };
    // Like empty breakpoints, empty meta is never stored.
    if (Object.keys(next).length === 0) delete updated.meta;
    else updated.meta = next as Block['meta'];
    return updated;
  };
  return {
    page: updateBlock(page, op.id, update),
    inverse: { type: 'updateMeta', id: op.id, patch: undo },
  };
}

/**
 * Applies one operation and returns the new page together with the operation that undoes it.
 * The given page is never changed; blocks the operation does not touch are shared.
 * Throws OperationError when the operation does not fit the page.
 */
export function applyOp(page: Page, op: Operation): ApplyResult {
  switch (op.type) {
    case 'insert':
      return insert(page, op);
    case 'remove':
      return remove(page, op);
    case 'move':
      return move(page, op);
    case 'updateProps':
      return updateProps(page, op);
    case 'updateStyle':
      return updateStyle(page, op);
    case 'updateMeta':
      return updateMeta(page, op);
  }
}

/**
 * Applies operations in order. All or nothing: if one fails, the error is thrown and no page is
 * returned. `inverses` are in the order that undoes the whole batch.
 */
export function applyOps(
  page: Page,
  ops: readonly Operation[],
): { page: Page; inverses: Operation[] } {
  let current = page;
  const inverses: Operation[] = [];
  for (const op of ops) {
    const result = applyOp(current, op);
    current = result.page;
    inverses.unshift(result.inverse);
  }
  return { page: current, inverses };
}
