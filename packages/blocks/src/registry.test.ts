import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import type { AnyBlockDefinition } from './defineBlock.js';
import { newBlock, registry } from './index.js';
import { createRegistry } from './registry.js';

const minimal = (type: string, extra: Partial<AnyBlockDefinition> = {}): AnyBlockDefinition => ({
  type,
  category: 'content',
  props: z.object({}),
  defaults: {},
  allowedChildren: [],
  styles: [],
  render: () => '',
  a11y: [],
  sketch: [],
  docs: { purpose: 'x', whenToUse: 'x', example: {} },
  labels: {
    bg: { name: type, description: type, props: {} },
    en: { name: type, description: type, props: {} },
  },
  ...extra,
});

describe('the block registry', () => {
  it('finds every block in src/blocks/ by itself', () => {
    expect(registry.all().map((definition) => definition.type)).toEqual([
      'button',
      'card',
      'column',
      'columns',
      'contact-form',
      'divider',
      'faq',
      'feature',
      'footer',
      'gallery',
      'heading',
      'illustration',
      'image',
      'marquee',
      'navigation',
      'page',
      'quote',
      'scene',
      'section',
      'spacer',
      'stats',
      'sticker',
      'text',
      'video',
    ]);
  });

  it('resolves categories in allowedChildren', () => {
    expect(registry.get('section')?.allowedChildren).toEqual([
      'button',
      'card',
      'contact-form',
      'divider',
      'faq',
      'feature',
      'gallery',
      'heading',
      'illustration',
      'image',
      'marquee',
      'quote',
      'stats',
      'sticker',
      'text',
      'video',
      'columns',
      'spacer',
    ]);
    expect(registry.canContain('card', 'card')).toBe(false);
    expect(registry.canContain('column', 'card')).toBe(true);
    expect(registry.canContain('columns', 'column')).toBe(true);
    expect(registry.canContain('section', 'column')).toBe(false);
    expect(registry.parentsOf('column')).toEqual(['columns']);
  });

  it('has labels in Bulgarian and English for every prop, named by .describe()', () => {
    for (const definition of registry.all()) {
      for (const [prop, schema] of Object.entries(definition.props.shape)) {
        const key = (schema as z.ZodType).description;
        expect(key, `${definition.type}.${prop} has no .describe()`).toBe(prop);
        expect(definition.labels.bg.props[prop]?.label, `${definition.type}.${prop}`).toBeTruthy();
        expect(definition.labels.en.props[prop]?.label, `${definition.type}.${prop}`).toBeTruthy();
      }
    }
  });

  it('names every option of enum props in both languages', () => {
    for (const definition of registry.all()) {
      for (const [prop, schema] of Object.entries(definition.props.shape)) {
        const inner = schema instanceof z.ZodOptional ? schema.unwrap() : schema;
        if (!(inner instanceof z.ZodEnum)) continue;
        for (const option of inner.options as string[]) {
          expect(
            definition.labels.bg.props[prop]?.options?.[option],
            `${prop}=${option}`,
          ).toBeTruthy();
          expect(
            definition.labels.en.props[prop]?.options?.[option],
            `${prop}=${option}`,
          ).toBeTruthy();
        }
      }
    }
  });

  it('lets people hide every block except the page, and only columns have a width', () => {
    for (const definition of registry.all()) {
      expect(definition.styles.includes('hidden'), definition.type).toBe(
        definition.type !== 'page',
      );
      expect(definition.styles.includes('span'), definition.type).toBe(
        definition.type === 'column',
      );
    }
  });

  it('gives every sketch signature a score between 0 and 1', () => {
    for (const definition of registry.all()) {
      for (const signature of definition.sketch) {
        expect(signature.score).toBeGreaterThan(0);
        expect(signature.score).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('createRegistry', () => {
  it('refuses a type defined twice', () => {
    expect(() => createRegistry([minimal('note'), minimal('note')])).toThrow(/defined twice/);
  });

  it('refuses defaults that do not match the props', () => {
    const broken = minimal('note', { props: z.object({ size: z.number() }), defaults: {} });
    expect(() => createRegistry([broken])).toThrow(/Defaults of "note"/);
  });

  it('refuses unknown or repeated style properties', () => {
    const unknown = minimal('note', { styles: ['colour' as never] });
    expect(() => createRegistry([unknown])).toThrow(/unknown or repeated style "colour"/);
    const repeated = minimal('note', { styles: ['color', 'color'] });
    expect(() => createRegistry([repeated])).toThrow(/repeated style "color"/);
  });

  it('refuses unknown child types and categories', () => {
    expect(() => createRegistry([minimal('box', { allowedChildren: ['ghost'] })])).toThrow(
      /unknown child type/,
    );
    expect(() => createRegistry([minimal('box', { allowedChildren: ['@widgets'] })])).toThrow(
      /unknown category/,
    );
  });
});

describe('newBlock', () => {
  it('creates a block with the default props and style of its type', () => {
    const column = newBlock('column', { id: 'left' });
    expect(column).toEqual({
      id: 'left',
      type: 'column',
      props: {},
      style: { base: { span: 6 } },
      children: [],
    });
    const heading = newBlock('heading', { props: { level: 1 } });
    expect(heading.props).toEqual({ text: 'Заглавие', level: 1 });
  });

  it('never shares the default style between blocks', () => {
    const first = newBlock('column');
    const second = newBlock('column');
    expect(first.style).not.toBe(second.style);
  });

  it('refuses unknown types', () => {
    expect(() => newBlock('carousel')).toThrow(/Unknown block type/);
  });
});
