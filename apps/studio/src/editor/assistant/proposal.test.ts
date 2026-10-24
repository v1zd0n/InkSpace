import { newBlock } from '@ssb/blocks';
import { createPage, findBlock, type Operation } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { i18n } from '../../i18n';
import { describeProposal, previewProposal, proposalSchema } from './proposal';

function samplePage() {
  return createPage({
    id: 'home',
    title: 'Начало',
    children: [
      newBlock('section', {
        id: 'hero',
        props: { label: 'Начало' },
        children: [
          newBlock('heading', { id: 'title', props: { text: 'Блогът на Мария', level: 1 } }),
          newBlock('text', { id: 'intro', props: { text: 'Здравейте!' } }),
        ],
      }),
      newBlock('footer', { id: 'footer', props: { text: '© 2026' } }),
    ],
  });
}

const t = i18n.t.bind(i18n);
const image = newBlock('image', {
  id: 'photo',
  props: { src: '/media/a.jpg', alt: 'Мария', decorative: false },
});

describe('previewProposal', () => {
  it('applies the operations to a copy and lists the blocks they add or change', () => {
    const page = samplePage();
    const ops: Operation[] = [
      { type: 'insert', parentId: 'hero', index: 1, block: image },
      { type: 'updateStyle', id: 'intro', breakpoint: 'base', patch: { fontSize: 'lg' } },
      { type: 'remove', id: 'footer' },
    ];
    const preview = previewProposal(page, ops);

    expect(preview?.changed).toEqual(['photo', 'intro']);
    expect(findBlock(preview!.page, 'photo')).toBeDefined();
    expect(findBlock(preview!.page, 'footer')).toBeUndefined();
    // The open page itself does not change.
    expect(findBlock(page, 'photo')).toBeUndefined();
  });

  it('refuses a proposal that no longer fits or breaks the rules of the blocks', () => {
    const page = samplePage();
    expect(previewProposal(page, [{ type: 'remove', id: 'gone' }])).toBeNull();
    // A footer may not go inside a heading.
    expect(
      previewProposal(page, [
        { type: 'insert', parentId: 'title', index: 0, block: newBlock('footer') },
      ]),
    ).toBeNull();
  });
});

describe('describeProposal', () => {
  it('says each change in plain words, with where new blocks go', () => {
    const page = samplePage();
    const lines = describeProposal(
      page,
      [
        { type: 'insert', parentId: 'hero', index: 1, block: image },
        {
          type: 'insert',
          parentId: 'root',
          index: 0,
          block: newBlock('section', { id: 'top', props: { label: 'Горе' } }),
        },
        { type: 'insert', parentId: 'top', index: 0, block: newBlock('text', { id: 'first' }) },
        { type: 'move', id: 'intro', newParentId: 'hero', index: 0 },
      ],
      'bg',
      t,
    );
    expect(lines).toEqual([
      'Ще добави „Снимка“ под „Заглавие, ниво 1: Блогът на Мария“.',
      'Ще добави „Секция“ в началото на страницата.',
      'Ще добави „Текст“ в началото на „Секция: Горе“.',
      'Ще премести „Текст: Здравейте!“ в началото на „Секция: Начало“.',
    ]);
  });

  it('names the changed settings and the view of a style change', () => {
    const lines = describeProposal(
      samplePage(),
      [
        { type: 'updateProps', id: 'title', patch: { text: 'Нов блог', level: 2 } },
        { type: 'updateStyle', id: 'intro', breakpoint: 'mobile', patch: { fontSize: 'lg' } },
        { type: 'updateMeta', id: 'intro', patch: { name: 'Встъпление' } },
        { type: 'remove', id: 'footer' },
      ],
      'bg',
      t,
    );
    expect(lines[0]).toMatch(/^Ще промени .+ и .+ на „Заглавие, ниво 1: Блогът на Мария“\.$/);
    expect(lines[1]).toBe('Ще промени вида на „Текст: Здравейте!“ на телефон.');
    expect(lines[2]).toBe('Ще промени бележките на „Текст: Здравейте!“ в редактора.');
    expect(lines[3]).toBe('Ще махне „Долна част: © 2026“.');
  });

  it('speaks English too', () => {
    const [line] = describeProposal(
      samplePage(),
      [{ type: 'insert', parentId: 'hero', index: 1, block: image }],
      'en',
      i18n.getFixedT('en'),
    );
    expect(line).toBe('Will add “Image” under “Heading, level 1: Блогът на Мария”.');
  });
});

describe('proposalSchema', () => {
  it('accepts operations of @ssb/schema only', () => {
    const base = { id: 'p1', pageId: 'home', baseVersion: 3 };
    expect(
      proposalSchema.safeParse({ ...base, operations: [{ type: 'remove', id: 'footer' }] }).success,
    ).toBe(true);
    expect(proposalSchema.safeParse({ ...base, operations: [] }).success).toBe(false);
    expect(
      proposalSchema.safeParse({ ...base, operations: [{ type: 'drop', id: 'footer' }] }).success,
    ).toBe(false);
  });
});
