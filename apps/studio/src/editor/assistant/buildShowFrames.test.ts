import { applyOp, type Block, createBlock, createPage, type Operation } from '@ssb/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  expandInserts,
  frameChanged,
  framePage,
  landingTarget,
  rebuildOperations,
  showFrames,
  stepKind,
  typedText,
  typingChunks,
  useBuildShow,
  withPartialText,
} from './buildShowFrames';

const block = (
  id: string,
  type: string,
  props: Record<string, unknown> = {},
  children: Block[] = [],
) => createBlock(type, { id, props, children });

const page = createPage({
  id: 'home',
  title: 'Начало',
  children: [
    block('hero', 'section', { tone: 'plain' }, [
      block('title', 'heading', { text: 'Здравей', level: 1 }),
    ]),
    block('about', 'text', { text: 'За мен' }),
  ],
});

const insertText: Operation = {
  type: 'insert',
  parentId: 'root',
  index: 2,
  block: block('more', 'text', { text: 'Пиша нещо хубаво за сайта' }),
};

describe('the kinds of work', () => {
  it('names each operation by its work', () => {
    expect(stepKind(insertText)).toBe('add');
    expect(stepKind({ type: 'remove', id: 'about' })).toBe('remove');
    expect(stepKind({ type: 'move', id: 'about', newParentId: 'root', index: 0 })).toBe('move');
    expect(stepKind({ type: 'updateProps', id: 'about', patch: { text: 'Ново' } })).toBe('type');
    expect(stepKind({ type: 'updateProps', id: 'hero', patch: { tone: 'dark' } })).toBe('paint');
    expect(stepKind({ type: 'updateProps', id: 'title', patch: { level: 2 } })).toBe('tune');
    expect(
      stepKind({
        type: 'updateStyle',
        id: 'title',
        breakpoint: 'base',
        patch: { color: 'red' },
      } as Operation),
    ).toBe('paint');
    expect(stepKind({ type: 'updateMeta', id: 'title', patch: {} } as Operation)).toBe('tune');
  });

  it('finds the text to type, but not markup or empty text', () => {
    expect(typedText(insertText)).toEqual({ key: 'text', text: 'Пиша нещо хубаво за сайта' });
    expect(typedText({ type: 'updateProps', id: 'a', patch: { text: '<b>x</b>' } })).toBeNull();
    expect(typedText({ type: 'updateProps', id: 'a', patch: { text: '  ' } })).toBeNull();
    expect(typedText({ type: 'remove', id: 'a' })).toBeNull();
    // A new section's label is not seen on the page, a new button's is.
    expect(
      typedText({ ...insertText, block: block('s', 'section', { label: 'За мен' }) }),
    ).toBeNull();
    expect(
      typedText({ ...insertText, block: block('b', 'button', { label: 'Пишете ни' }) }),
    ).toEqual({
      key: 'label',
      text: 'Пишете ни',
    });
  });
});

describe('typing', () => {
  it('grows by words and ends with the whole text', () => {
    const chunks = typingChunks('едно две три четири');
    expect(chunks.at(-1)).toBe('едно две три четири');
    expect(chunks[0]).toBe('едно ');
    chunks.reduce((before, chunk) => {
      expect(chunk.startsWith(before)).toBe(true);
      return chunk;
    }, '');
  });

  it('keeps to the most chunks asked for, and splits one long word', () => {
    expect(
      typingChunks(Array.from({ length: 60 }, (_, i) => `w${i}`).join(' '), 12).length,
    ).toBeLessThanOrEqual(12);
    expect(typingChunks('Здравейте').at(-1)).toBe('Здравейте');
    expect(typingChunks('Здравейте').length).toBeGreaterThan(1);
  });

  it('writes the beginning into an update or a new block', () => {
    expect(
      withPartialText(
        { type: 'updateProps', id: 'a', patch: { text: 'abc', level: 2 } },
        'text',
        'a',
      ),
    ).toEqual({
      type: 'updateProps',
      id: 'a',
      patch: { text: 'a', level: 2 },
    });
    const partial = withPartialText(insertText, 'text', 'Пиша');
    expect(partial.type === 'insert' && partial.block.props.text).toBe('Пиша');
    expect(withPartialText({ type: 'remove', id: 'a' }, 'text', 'x')).toEqual({
      type: 'remove',
      id: 'a',
    });
  });
});

describe('where the cursor goes', () => {
  it('points under the block before, at the top of a parent, or at the top of the page', () => {
    expect(landingTarget(page, 'root', 1)).toEqual({ id: 'hero', edge: 'bottom' });
    expect(landingTarget(page, 'hero', 0)).toEqual({ id: 'hero', edge: 'top' });
    expect(landingTarget(page, 'root', 0)).toEqual({ id: null, edge: 'top' });
  });
});

describe('the frames of a show', () => {
  const ops: Operation[] = [
    insertText,
    { type: 'updateProps', id: 'hero', patch: { tone: 'dark' } },
    { type: 'remove', id: 'about' },
  ];

  it('goes to the work, types the text a few words at a time, then does it', () => {
    const frames = showFrames(page, ops, false);
    expect(frames[0]).toMatchObject({
      step: 0,
      applied: 0,
      kind: 'add',
      cursor: { id: 'about', edge: 'bottom' },
    });
    const typing = frames.filter((frame) => frame.partial);
    expect(typing.length).toBeGreaterThan(0);
    expect(typing.every((frame) => frame.kind === 'type' && frame.step === 0)).toBe(true);
    const last = frames.at(-1)!;
    expect(last).toMatchObject({ step: 2, applied: 3, kind: 'remove' });
    expect(new Set(frames.map((frame) => frame.step))).toEqual(new Set([0, 1, 2]));
  });

  it('with less motion has one still frame per step', () => {
    const frames = showFrames(page, ops, true);
    expect(frames).toHaveLength(3);
    expect(frames.every((frame) => frame.still && !frame.partial)).toBe(true);
    expect(frames.map((frame) => frame.applied)).toEqual([1, 2, 3]);
  });

  it('shows the page of each frame with operations, ending at the whole change', () => {
    const frames = showFrames(page, ops, false);
    const typingFrame = frames.find((frame) => frame.partial)!;
    const shown = framePage(page, ops, typingFrame);
    const typed = shown.root.children.find((child) => child.id === 'more')!;
    expect(String(typed.props.text).length).toBeLessThan(
      String(insertText.type === 'insert' && insertText.block.props.text).length,
    );
    let whole = page;
    for (const op of ops) whole = applyOp(whole, op).page;
    expect(framePage(page, ops, frames.at(-1)!)).toEqual(whole);
    // The open page was never changed.
    expect(page.root.children.map((child) => child.id)).toEqual(['hero', 'about']);
  });

  it('lists the touched blocks with the one worked on first', () => {
    const frames = showFrames(page, ops, false);
    const paintFrame = frames.find((frame) => frame.step === 1)!;
    expect(frameChanged(ops, paintFrame)).toEqual(['hero', 'more']);
  });
});

describe('a section assembled piece by piece', () => {
  it('puts in the block, then its children, and ends at the same page', () => {
    const section: Operation = {
      type: 'insert',
      parentId: 'root',
      index: 2,
      block: block('contact', 'section', {}, [
        block('contact-title', 'heading', { text: 'Пишете ни', level: 2 }),
        block('form', 'contact-form'),
      ]),
    };
    const ops = expandInserts([section, { type: 'remove', id: 'about' }]);
    expect(ops.map((op) => (op.type === 'insert' ? op.block.id : op.type))).toEqual([
      'contact',
      'contact-title',
      'form',
      'remove',
    ]);
    let expanded = page;
    for (const op of ops) expanded = applyOp(expanded, op).page;
    let direct = applyOp(page, section).page;
    direct = applyOp(direct, { type: 'remove', id: 'about' }).page;
    expect(expanded).toEqual(direct);
  });
});

describe('a site built again', () => {
  it('starts from a page without blocks and puts every block in, parents first', () => {
    const { base, ops } = rebuildOperations(page);
    expect(base.root.children).toEqual([]);
    expect(ops.map((op) => op.type === 'insert' && op.block.id)).toEqual([
      'hero',
      'title',
      'about',
    ]);
    let built = base;
    for (const op of ops) built = applyOp(built, op).page;
    expect(built.root).toEqual(page.root);
  });
});

describe('the show store', () => {
  beforeEach(() => useBuildShow.getState().reset());
  const start = (id = 'p1') =>
    useBuildShow
      .getState()
      .start({ id, pageId: 'home', base: page, ops: [insertText], sentences: ['Добавя.'] }, true);

  it('plays to the end and remembers what it played', () => {
    start();
    expect(useBuildShow.getState().show?.index).toBe(0);
    expect(useBuildShow.getState().next()).toBe(false);
    expect(useBuildShow.getState().show).toBeNull();
    expect(useBuildShow.getState().played).toEqual(['p1']);
  });

  it('goes faster in turns and stops at once', () => {
    expect(useBuildShow.getState().faster()).toBe(2);
    expect(useBuildShow.getState().faster()).toBe(4);
    expect(useBuildShow.getState().faster()).toBe(1);
    start();
    useBuildShow.getState().stop();
    expect(useBuildShow.getState().show).toBeNull();
    expect(useBuildShow.getState().ended).toBe('done');
    start('p2');
    useBuildShow.getState().cancel();
    expect(useBuildShow.getState().ended).toBe('cancelled');
    expect(useBuildShow.getState().next()).toBe(false);
  });

  it('plays nothing for no operations', () => {
    useBuildShow
      .getState()
      .start({ id: 'x', pageId: 'home', base: page, ops: [], sentences: [] }, false);
    expect(useBuildShow.getState().show).toBeNull();
  });
});
