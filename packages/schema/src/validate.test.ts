import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createBlock } from './block.js';
import { applyOp } from './operations.js';
import { testPage } from './testPage.js';
import { type BlockDefinitionLike, type BlockRegistryLike, checkOp, validate } from './validate.js';

const content = ['heading', 'text', 'image', 'button', 'columns'];
const definitions: BlockDefinitionLike[] = [
  { type: 'page', props: z.object({}), allowedChildren: ['section', 'columns', 'footer'] },
  { type: 'section', props: z.object({}), allowedChildren: content },
  { type: 'columns', props: z.object({}), allowedChildren: ['column'] },
  { type: 'column', props: z.object({}), allowedChildren: content },
  {
    type: 'heading',
    props: z.object({ text: z.string().max(200), level: z.number().int().min(1).max(6) }),
    allowedChildren: [],
  },
  { type: 'text', props: z.object({ text: z.string() }), allowedChildren: [] },
  { type: 'image', props: z.object({ src: z.string(), alt: z.string() }), allowedChildren: [] },
  { type: 'button', props: z.object({ label: z.string() }), allowedChildren: [] },
  { type: 'footer', props: z.object({ text: z.string() }), allowedChildren: ['text'] },
];
const registry: BlockRegistryLike = {
  get: (type) => definitions.find((definition) => definition.type === type),
};

describe('validate', () => {
  it('accepts a correct page', () => {
    const result = validate(testPage(), registry);
    expect(result).toEqual({ ok: true, page: testPage() });
  });

  it('reports a page that does not match the format', () => {
    const result = validate({ id: 'home', title: 'Начало' }, registry);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.issues.every((issue) => issue.code === 'invalid_shape')).toBe(true);
  });

  it('reports a root that is not a page block', () => {
    const page = { ...testPage(), root: createBlock('section', { id: 'root' }) };
    expect(validate(page, registry)).toMatchObject({
      ok: false,
      issues: [{ code: 'root_type', blockId: 'root' }],
    });
  });

  it('reports unknown block types, invalid props and children that are not allowed', () => {
    let page = testPage();
    page = applyOp(page, {
      type: 'insert',
      parentId: 'hero',
      index: 0,
      block: createBlock('carousel', { id: 'slides' }),
    }).page;
    page = applyOp(page, { type: 'updateProps', id: 'title', patch: { level: 9 } }).page;
    page = applyOp(page, {
      type: 'insert',
      parentId: 'cols',
      index: 0,
      block: createBlock('text', { id: 'stray', props: { text: 'Без колона' } }),
    }).page;

    const result = validate(page, registry);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map(({ code, blockId }) => ({ code, blockId }))).toEqual([
      { code: 'unknown_type', blockId: 'slides' },
      { code: 'invalid_props', blockId: 'title' },
      { code: 'child_not_allowed', blockId: 'stray' },
    ]);
    expect(result.issues[1]?.path).toEqual([
      'root',
      'children',
      0,
      'children',
      1,
      'props',
      'level',
    ]);
  });

  it('reports ids used twice', () => {
    const page = testPage();
    const copy = JSON.parse(JSON.stringify(page)) as typeof page;
    copy.root.children[0]?.children.push(
      createBlock('text', { id: 'photo', props: { text: 'x' } }),
    );
    const result = validate(copy, registry);
    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: 'duplicate_id', blockId: 'photo' }],
    });
  });
});

describe('checkOp', () => {
  it('returns null for an operation that keeps the page valid', () => {
    const op = {
      type: 'insert',
      parentId: 'hero',
      index: 0,
      block: createBlock('text', { id: 'note', props: { text: 'Здравей' } }),
    } as const;
    expect(checkOp(testPage(), op, registry)).toBeNull();
  });

  it('explains why an operation is not allowed', () => {
    expect(
      checkOp(
        testPage(),
        {
          type: 'insert',
          parentId: 'cols',
          index: 0,
          block: createBlock('heading', { id: 'h', props: { text: 'x', level: 2 } }),
        },
        registry,
      ),
    ).toMatchObject({ code: 'child_not_allowed', blockId: 'h' });

    expect(
      checkOp(testPage(), { type: 'move', id: 'photo', newParentId: 'cols', index: 0 }, registry),
    ).toMatchObject({ code: 'child_not_allowed', blockId: 'photo' });

    expect(
      checkOp(testPage(), { type: 'updateProps', id: 'title', patch: { level: 0 } }, registry),
    ).toMatchObject({ code: 'invalid_props', blockId: 'title' });

    expect(
      checkOp(testPage(), { type: 'move', id: 'cols', newParentId: 'left', index: 0 }, registry),
    ).toMatchObject({ code: 'invalid_move' });
  });

  it('ignores problems the page already had before the operation', () => {
    const broken = applyOp(testPage(), {
      type: 'updateProps',
      id: 'title',
      patch: { level: 9 },
    }).page;
    expect(
      checkOp(broken, { type: 'updateProps', id: 'intro', patch: { text: 'Ново' } }, registry),
    ).toBeNull();
  });
});
