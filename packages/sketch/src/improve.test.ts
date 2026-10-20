import { newBlock, registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import {
  blockCatalogue,
  checkImprovement,
  maxImprovedBlocks,
  outlineChanges,
  sketchSvg,
  standInImprovement,
} from './improve.js';
import { emptySketch } from './types.js';

const block = (type: string, children: Block[] = [], props: Record<string, unknown> = {}) =>
  newBlock(type, { children, props });

describe('the block catalogue', () => {
  it('has every block a page may have, with what it is for and what it may hold', () => {
    const catalogue = blockCatalogue(registry);
    expect(catalogue.map((entry) => entry.type)).not.toContain('page');
    const section = catalogue.find((entry) => entry.type === 'section')!;
    expect(section.purpose).toMatch(/\w/);
    expect(section.allowedChildren).toContain('heading');
    expect(catalogue.find((entry) => entry.type === 'columns')!.allowedChildren).toEqual([
      'column',
    ]);
  });
});

describe('checking an answer', () => {
  it('takes valid blocks of a page', () => {
    const blocks = [block('section', [block('heading', [], { text: 'Блог', level: 1 })])];
    expect(checkImprovement(blocks, registry)).toEqual({ ok: true, blocks });
  });

  it('refuses everything else as a whole', () => {
    expect(checkImprovement({ blocks: [] }, registry)).toEqual({
      ok: false,
      problem: 'invalid_shape',
    });
    expect(checkImprovement([], registry)).toEqual({ ok: false, problem: 'empty' });
    const unknown = { ...block('section'), type: 'carousel' };
    expect(checkImprovement([unknown], registry)).toEqual({ ok: false, problem: 'invalid_page' });
    const misplaced = [block('heading', [], { text: 'x', level: 2 })];
    expect(checkImprovement([block('columns', misplaced)], registry)).toMatchObject({ ok: false });
    const badProps = [block('section', [block('heading', [], { text: '', level: 9 })])];
    expect(checkImprovement(badProps, registry)).toEqual({ ok: false, problem: 'invalid_page' });
    const twice = block('section');
    expect(checkImprovement([twice, twice], registry)).toEqual({
      ok: false,
      problem: 'invalid_page',
    });
    const many = Array.from({ length: maxImprovedBlocks + 1 }, () => block('spacer'));
    expect(checkImprovement(many, registry)).toEqual({ ok: false, problem: 'too_many' });
  });
});

describe('outlineChanges', () => {
  const draft = [
    block('section', [block('text'), block('image')]),
    block('section', [block('text')]),
  ];

  it('says which blocks changed, were added and were removed', () => {
    const improved = [
      block('section', [block('heading', [], { text: 'Блог', level: 1 }), block('image')]),
      block('footer', [block('text'), block('button')]),
    ];
    expect(outlineChanges(draft, improved)).toEqual([
      { kind: 'changed', from: 'text', to: 'heading', position: 2 },
      { kind: 'changed', from: 'section', to: 'footer', position: 4 },
      { kind: 'added', type: 'button', position: 6 },
    ]);
    expect(outlineChanges(draft, draft)).toEqual([]);
    expect(outlineChanges(draft, [draft[0]!])).toEqual([
      { kind: 'removed', type: 'section', position: 4 },
      { kind: 'removed', type: 'text', position: 5 },
    ]);
  });
});

describe('the stand-in for the model', () => {
  it('finds the footer, starts sections with a heading and keeps one main heading', () => {
    const draft = [
      block('section', [block('text', [], { text: '  Блогът\nна Мария ' }), block('image')]),
      block('section', [
        block('heading', [], { text: 'Статии', level: 1 }),
        block('text', [], { text: 'Първа' }),
      ]),
      block('section', [block('text', [], { text: '© 2026' }), block('button')]),
    ];
    const { blocks, rules } = standInImprovement(draft);
    expect(rules).toEqual(['footer', 'heading', 'mainHeading']);
    expect(blocks[0]!.children[0]).toMatchObject({
      type: 'heading',
      props: { text: 'Блогът на Мария', level: 1 },
    });
    expect(blocks[1]!.children[0]!.props.level).toBe(2);
    expect(blocks[2]!.type).toBe('footer');
    expect(checkImprovement(blocks, registry).ok).toBe(true);
    // The draft itself is left as it was.
    expect(draft[0]!.children[0]!.type).toBe('text');
  });

  it('changes nothing on a page that is already built well', () => {
    const page = [
      block('navigation'),
      block('section', [block('heading', [], { text: 'Блог', level: 1 }), block('text')]),
      block('footer', [block('text')]),
    ];
    expect(standInImprovement(page)).toEqual({ blocks: page, rules: [] });
  });
});

describe('sketchSvg', () => {
  it('draws the strokes and the palette shapes for a model that reads pictures', () => {
    const svg = sketchSvg({
      ...emptySketch(),
      strokes: [
        {
          id: 's',
          pointer: 'pen',
          points: [
            [10, 20, 0, 0.5],
            [30.04, 40, 1, 0.5],
          ],
        },
      ],
      shapes: [{ id: 'p', kind: 'image', x: 100, y: 100, width: 200, height: 100 }],
    });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 1280 1800"/);
    expect(svg).toContain('<polyline points="10,20 30,40"/>');
    expect(svg).toContain('<rect x="100" y="100" width="200" height="100"/>');
  });
});
