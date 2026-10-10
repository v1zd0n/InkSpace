import { describe, expect, it } from 'vitest';

import { createBlock } from './block.js';
import {
  applyOp,
  applyOps,
  type Operation,
  OperationError,
  operationSchema,
} from './operations.js';
import type { Page } from './page.js';
import { testPage } from './testPage.js';
import { findBlock } from './tree.js';

function childIds(page: Page, id: string): string[] {
  return findBlock(page, id)?.block.children.map((child) => child.id) ?? [];
}

/** Applies `op`, then its inverse, and checks the page is back to the start. */
function expectInverseRestores(page: Page, op: Operation) {
  const { page: changed, inverse } = applyOp(page, op);
  expect(applyOp(changed, inverse).page).toEqual(page);
  return changed;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof OperationError) return error.code;
    throw error;
  }
  return undefined;
}

describe('insert', () => {
  const button = createBlock('button', {
    id: 'cta',
    props: { label: 'Свържи се', href: '#kontakt' },
  });

  it('adds the block at the index', () => {
    const { page, inverse } = applyOp(testPage(), {
      type: 'insert',
      parentId: 'hero',
      index: 1,
      block: button,
    });
    expect(childIds(page, 'hero')).toEqual(['title', 'cta', 'intro']);
    expect(inverse).toEqual({ type: 'remove', id: 'cta' });
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), {
      type: 'insert',
      parentId: 'right',
      index: 0,
      block: button,
    });
  });

  it('can add at the end', () => {
    const { page } = applyOp(testPage(), {
      type: 'insert',
      parentId: 'hero',
      index: 2,
      block: button,
    });
    expect(childIds(page, 'hero')).toEqual(['title', 'intro', 'cta']);
  });

  it('refuses an unknown parent, a bad index or an id that is already used', () => {
    const page = testPage();
    expect(
      codeOf(() => applyOp(page, { type: 'insert', parentId: 'nope', index: 0, block: button })),
    ).toBe('not_found');
    expect(
      codeOf(() => applyOp(page, { type: 'insert', parentId: 'hero', index: 3, block: button })),
    ).toBe('index_out_of_range');
    const duplicate = createBlock('text', { id: 'intro' });
    expect(
      codeOf(() => applyOp(page, { type: 'insert', parentId: 'hero', index: 0, block: duplicate })),
    ).toBe('duplicate_id');
    const nestedDuplicate = createBlock('section', {
      id: 'new',
      children: [createBlock('text', { id: 'photo' })],
    });
    expect(
      codeOf(() =>
        applyOp(page, { type: 'insert', parentId: 'root', index: 0, block: nestedDuplicate }),
      ),
    ).toBe('duplicate_id');
  });
});

describe('remove', () => {
  it('removes the block with its children', () => {
    const { page, inverse } = applyOp(testPage(), { type: 'remove', id: 'cols' });
    expect(childIds(page, 'root')).toEqual(['hero', 'foot']);
    expect(findBlock(page, 'photo')).toBeUndefined();
    expect(inverse).toMatchObject({ type: 'insert', parentId: 'root', index: 1 });
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), { type: 'remove', id: 'cols' });
    expectInverseRestores(testPage(), { type: 'remove', id: 'title' });
  });

  it('refuses the root and unknown ids', () => {
    expect(codeOf(() => applyOp(testPage(), { type: 'remove', id: 'root' }))).toBe(
      'cannot_remove_root',
    );
    expect(codeOf(() => applyOp(testPage(), { type: 'remove', id: 'nope' }))).toBe('not_found');
  });
});

describe('move', () => {
  it('moves a block to another parent', () => {
    const { page, inverse } = applyOp(testPage(), {
      type: 'move',
      id: 'photo',
      newParentId: 'right',
      index: 0,
    });
    expect(childIds(page, 'left')).toEqual([]);
    expect(childIds(page, 'right')).toEqual(['photo']);
    expect(inverse).toEqual({ type: 'move', id: 'photo', newParentId: 'left', index: 0 });
  });

  it('moves within the same parent, the index being the final position', () => {
    const down = applyOp(testPage(), { type: 'move', id: 'hero', newParentId: 'root', index: 2 });
    expect(childIds(down.page, 'root')).toEqual(['cols', 'foot', 'hero']);
    const up = applyOp(testPage(), { type: 'move', id: 'foot', newParentId: 'root', index: 0 });
    expect(childIds(up.page, 'root')).toEqual(['foot', 'hero', 'cols']);
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), { type: 'move', id: 'photo', newParentId: 'hero', index: 1 });
    expectInverseRestores(testPage(), { type: 'move', id: 'hero', newParentId: 'root', index: 2 });
    expectInverseRestores(testPage(), { type: 'move', id: 'foot', newParentId: 'root', index: 0 });
    expectInverseRestores(testPage(), { type: 'move', id: 'intro', newParentId: 'hero', index: 1 });
  });

  it('refuses to move a block into itself or into its own children', () => {
    expect(
      codeOf(() =>
        applyOp(testPage(), { type: 'move', id: 'cols', newParentId: 'cols', index: 0 }),
      ),
    ).toBe('invalid_move');
    expect(
      codeOf(() =>
        applyOp(testPage(), { type: 'move', id: 'cols', newParentId: 'left', index: 0 }),
      ),
    ).toBe('invalid_move');
  });

  it('refuses the root, unknown ids and indexes past the end', () => {
    const page = testPage();
    expect(
      codeOf(() => applyOp(page, { type: 'move', id: 'root', newParentId: 'hero', index: 0 })),
    ).toBe('cannot_move_root');
    expect(
      codeOf(() => applyOp(page, { type: 'move', id: 'nope', newParentId: 'hero', index: 0 })),
    ).toBe('not_found');
    expect(
      codeOf(() => applyOp(page, { type: 'move', id: 'title', newParentId: 'nope', index: 0 })),
    ).toBe('not_found');
    // hero keeps one child once title has left it, so index 2 is past the end.
    expect(
      codeOf(() => applyOp(page, { type: 'move', id: 'title', newParentId: 'hero', index: 2 })),
    ).toBe('index_out_of_range');
  });
});

describe('updateProps', () => {
  it('changes, adds and removes props', () => {
    const { page, inverse } = applyOp(testPage(), {
      type: 'updateProps',
      id: 'title',
      patch: { text: 'Нова история', level: null, subtitle: 'от Мария' },
    });
    expect(findBlock(page, 'title')?.block.props).toEqual({
      text: 'Нова история',
      subtitle: 'от Мария',
    });
    expect(inverse).toEqual({
      type: 'updateProps',
      id: 'title',
      patch: { text: 'Моята история', level: 1, subtitle: null },
    });
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), {
      type: 'updateProps',
      id: 'title',
      patch: { text: 'Нова история', level: null, subtitle: 'от Мария' },
    });
  });

  it('stores a prop called __proto__ as plain data', () => {
    const { page } = applyOp(testPage(), {
      type: 'updateProps',
      id: 'title',
      patch: JSON.parse('{"__proto__": {"polluted": true}}') as Record<string, unknown>,
    });
    const props = findBlock(page, 'title')?.block.props ?? {};
    expect(Object.getPrototypeOf(props)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('updateStyle', () => {
  it('changes one breakpoint; null goes back to the inherited value', () => {
    const { page, inverse } = applyOp(testPage(), {
      type: 'updateStyle',
      id: 'title',
      breakpoint: 'mobile',
      patch: { fontSize: null, textAlign: 'left' },
    });
    expect(findBlock(page, 'title')?.block.style).toEqual({
      base: { textAlign: 'center' },
      mobile: { textAlign: 'left' },
    });
    expect(inverse).toEqual({
      type: 'updateStyle',
      id: 'title',
      breakpoint: 'mobile',
      patch: { fontSize: 'xl', textAlign: null },
    });
  });

  it('removes a breakpoint that becomes empty and adds one that did not exist', () => {
    const cleared = applyOp(testPage(), {
      type: 'updateStyle',
      id: 'title',
      breakpoint: 'mobile',
      patch: { fontSize: null },
    });
    expect(findBlock(cleared.page, 'title')?.block.style).toEqual({
      base: { textAlign: 'center' },
    });

    const added = applyOp(testPage(), {
      type: 'updateStyle',
      id: 'intro',
      breakpoint: 'tablet',
      patch: { fontSize: 'lg' },
    });
    expect(findBlock(added.page, 'intro')?.block.style).toEqual({ tablet: { fontSize: 'lg' } });
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), {
      type: 'updateStyle',
      id: 'title',
      breakpoint: 'mobile',
      patch: { fontSize: null },
    });
    expectInverseRestores(testPage(), {
      type: 'updateStyle',
      id: 'intro',
      breakpoint: 'tablet',
      patch: { fontSize: 'lg', hidden: true },
    });
  });
});

describe('updateMeta', () => {
  it('renames a block and removes meta that becomes empty', () => {
    const renamed = applyOp(testPage(), {
      type: 'updateMeta',
      id: 'intro',
      patch: { name: 'Увод' },
    });
    expect(findBlock(renamed.page, 'intro')?.block.meta).toEqual({ name: 'Увод' });

    const cleared = applyOp(renamed.page, {
      type: 'updateMeta',
      id: 'intro',
      patch: { name: null },
    });
    expect(findBlock(cleared.page, 'intro')?.block).not.toHaveProperty('meta');
  });

  it('is undone by its inverse', () => {
    expectInverseRestores(testPage(), { type: 'updateMeta', id: 'intro', patch: { name: 'Увод' } });
    expectInverseRestores(testPage(), { type: 'updateMeta', id: 'hero', patch: { name: null } });
  });
});

describe('applyOp', () => {
  it('never changes the page it is given and shares the blocks it did not touch', () => {
    const page = deepFreeze(testPage());
    const { page: changed } = applyOp(page, {
      type: 'updateProps',
      id: 'title',
      patch: { level: 2 },
    });

    expect(findBlock(page, 'title')?.block.props.level).toBe(1);
    expect(findBlock(changed, 'title')?.block.props.level).toBe(2);
    expect(findBlock(changed, 'cols')?.block).toBe(findBlock(page, 'cols')?.block);
  });

  it('refuses unknown ids for updates', () => {
    expect(codeOf(() => applyOp(testPage(), { type: 'updateProps', id: 'x', patch: {} }))).toBe(
      'not_found',
    );
  });
});

describe('applyOps', () => {
  it('applies a batch and returns the inverses in the order that undoes it', () => {
    const start = testPage();
    const { page, inverses } = applyOps(start, [
      { type: 'insert', parentId: 'right', index: 0, block: createBlock('text', { id: 'note' }) },
      { type: 'move', id: 'note', newParentId: 'hero', index: 0 },
      { type: 'updateProps', id: 'note', patch: { text: 'Бележка' } },
    ]);
    expect(childIds(page, 'hero')).toEqual(['note', 'title', 'intro']);
    expect(inverses.map((op) => op.type)).toEqual(['updateProps', 'move', 'remove']);
    expect(applyOps(page, inverses).page).toEqual(start);
  });

  it('applies nothing when one operation fails', () => {
    expect(() =>
      applyOps(testPage(), [
        { type: 'remove', id: 'intro' },
        { type: 'remove', id: 'intro' },
      ]),
    ).toThrow(OperationError);
  });
});

describe('operationSchema', () => {
  it('accepts every operation type', () => {
    const ops: Operation[] = [
      { type: 'insert', parentId: 'hero', index: 0, block: createBlock('text', { id: 'x' }) },
      { type: 'remove', id: 'x' },
      { type: 'move', id: 'x', newParentId: 'hero', index: 1 },
      { type: 'updateProps', id: 'x', patch: { text: 'Здравей' } },
      { type: 'updateStyle', id: 'x', breakpoint: 'tablet', patch: { span: 6, hidden: null } },
      { type: 'updateMeta', id: 'x', patch: { name: 'Бележка' } },
    ];
    for (const op of ops) expect(operationSchema.parse(op)).toEqual(op);
  });

  it('rejects broken operations', () => {
    const broken = [
      { type: 'delete', id: 'x' },
      { type: 'insert', parentId: 'hero', index: -1, block: createBlock('text', { id: 'x' }) },
      { type: 'updateStyle', id: 'x', breakpoint: 'desktop', patch: {} },
      { type: 'updateStyle', id: 'x', breakpoint: 'base', patch: { color: 'red' } },
      { type: 'remove', id: 'x', extra: true },
    ];
    for (const op of broken)
      expect(operationSchema.safeParse(op).success, JSON.stringify(op)).toBe(false);
  });
});
