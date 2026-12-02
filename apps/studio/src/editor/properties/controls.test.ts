import { registry } from '@ssb/blocks';
import { styleDeclSchema, type StyleProperty } from '@ssb/schema';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { fieldSpec, fieldSpecs, longTextLength, styleFieldSpecs } from './controls';

describe('fieldSpec: from a schema type to a control', () => {
  it('gives short strings a text field and long strings a text area', () => {
    expect(fieldSpec('title', z.string().min(1).max(80))).toMatchObject({
      kind: 'text',
      minLength: 1,
      maxLength: 80,
      optional: false,
    });
    expect(fieldSpec('bio', z.string().max(longTextLength + 1)).kind).toBe('textarea');
    expect(fieldSpec('note', z.string()).kind).toBe('text');
  });

  it('follows .meta({ control }) for text areas, links, images and colours', () => {
    expect(fieldSpec('text', z.string().max(50).meta({ control: 'textarea' })).kind).toBe(
      'textarea',
    );
    expect(fieldSpec('href', z.string().max(2048).meta({ control: 'url' }))).toMatchObject({
      kind: 'url',
      maxLength: 2048,
    });
    expect(fieldSpec('src', z.string().meta({ control: 'image' })).kind).toBe('image');
    expect(fieldSpec('tint', z.string().meta({ control: 'colour' })).kind).toBe('colour');
  });

  it('gives enums a select with their values in order', () => {
    expect(fieldSpec('variant', z.enum(['primary', 'secondary']))).toMatchObject({
      kind: 'select',
      options: ['primary', 'secondary'],
    });
  });

  it('gives numbers with both limits a number field and a slider', () => {
    expect(fieldSpec('level', z.number().int().min(1).max(6))).toMatchObject({
      kind: 'number',
      min: 1,
      max: 6,
      step: 1,
      slider: true,
    });
    const open = fieldSpec('ratio', z.number().min(0));
    expect(open).toMatchObject({ kind: 'number', min: 0, slider: false });
    expect(open.max).toBeUndefined();
    expect(open.step).toBeUndefined();
  });

  it('gives booleans a switch and nested objects a fieldset', () => {
    expect(fieldSpec('newTab', z.boolean()).kind).toBe('switch');
    const link = fieldSpec('link', z.object({ href: z.string(), external: z.boolean() }));
    expect(link.kind).toBe('fieldset');
    expect(link.fields?.map((field) => [field.name, field.kind])).toEqual([
      ['href', 'text'],
      ['external', 'switch'],
    ]);
  });

  it('marks optional, nullable and defaulted values as optional', () => {
    expect(fieldSpec('a', z.string().optional()).optional).toBe(true);
    expect(fieldSpec('b', z.string().nullable()).optional).toBe(true);
    expect(fieldSpec('c', z.enum(['x', 'y']).default('x'))).toMatchObject({
      kind: 'select',
      optional: true,
    });
  });

  it('reads the label key from .describe() and the group from .meta() on either side of .optional()', () => {
    expect(fieldSpec('caption', z.string().optional().describe('caption')).labelKey).toBe(
      'caption',
    );
    expect(fieldSpec('x', z.string().describe('inner').optional()).labelKey).toBe('inner');
    expect(fieldSpec('y', z.string()).labelKey).toBe('y');
    expect(fieldSpec('anchor', z.string().optional().meta({ group: 'advanced' })).group).toBe(
      'advanced',
    );
    expect(fieldSpec('url', z.string().meta({ control: 'url' }).optional()).kind).toBe('url');
    expect(fieldSpec('text', z.string()).group).toBe('content');
  });

  it('turns token references into token pickers by asking the schema', () => {
    expect(fieldSpec('color', styleDeclSchema.shape.color)).toMatchObject({
      kind: 'colour',
      optional: true,
      options: [
        'token:primary',
        'token:secondary',
        'token:background',
        'token:text',
        'token:accent',
      ],
    });
    const padding = fieldSpec('padding', styleDeclSchema.shape.padding);
    expect(padding.kind).toBe('token');
    expect(padding.options).toHaveLength(10);
    expect(padding.options?.[0]).toBe('token:space-1');
    expect(fieldSpec('borderRadius', styleDeclSchema.shape.borderRadius).options).toEqual([
      'token:radius-sm',
      'token:radius-md',
      'token:radius-lg',
    ]);
  });

  it('uses a custom control only when the studio registered it', () => {
    const schema = z.number().int().min(1).max(6).meta({ control: 'heading-level' });
    expect(fieldSpec('level', schema, new Set(['heading-level']))).toMatchObject({
      kind: 'custom',
      control: 'heading-level',
    });
    // Without the custom control the generic one still works.
    expect(fieldSpec('level', schema).kind).toBe('number');
  });

  it('says when it has no control for a type', () => {
    expect(fieldSpec('tags', z.array(z.string())).kind).toBe('unsupported');
    expect(fieldSpec('either', z.union([z.string(), z.number()])).kind).toBe('unsupported');
  });

  it('keeps the whole schema, so values are checked with every rule of the field', () => {
    const schema = z
      .string()
      .regex(/^[a-z]+$/)
      .optional();
    const spec = fieldSpec('anchor', schema);
    expect(spec.schema).toBe(schema);
    expect(spec.schema.safeParse('Abc').success).toBe(false);
  });
});

describe('fieldSpecs and styleFieldSpecs', () => {
  it('lists the fields of an object in declaration order', () => {
    const specs = fieldSpecs(z.object({ b: z.string(), a: z.boolean() }));
    expect(specs.map((spec) => spec.name)).toEqual(['b', 'a']);
  });

  it('gives every prop of every block a control, so no block needs its own panel code', () => {
    for (const definition of registry.all()) {
      for (const spec of fieldSpecs(definition.props)) {
        expect(spec.kind, `${definition.type}.${spec.name}`).not.toBe('unsupported');
      }
    }
  });

  it('maps the props of the blocks to the expected controls', () => {
    const kinds = (type: string) =>
      Object.fromEntries(
        fieldSpecs(registry.get(type)!.props).map((spec) => [spec.name, spec.kind]),
      );
    expect(kinds('heading')).toEqual({
      text: 'text',
      level: 'number',
      eyebrow: 'text',
      accent: 'text',
      accentStyle: 'select',
    });
    expect(kinds('text')).toEqual({ text: 'textarea' });
    // An image description may be a few sentences long.
    expect(kinds('image')).toEqual({
      src: 'image',
      alt: 'textarea',
      decorative: 'switch',
      caption: 'textarea',
    });
    expect(kinds('button')).toEqual({
      label: 'text',
      href: 'url',
      newTab: 'switch',
      storefront: 'switch',
      variant: 'select',
    });
    expect(kinds('section')).toEqual({
      label: 'text',
      tone: 'select',
      image: 'image',
      overlay: 'select',
      height: 'select',
      entrance: 'select',
      startsAt: 'text',
      motion: 'select',
      edge: 'select',
      texture: 'select',
      atmosphere: 'select',
      drawing: 'image',
      anchor: 'text',
    });
    expect(kinds('illustration')).toEqual({
      art: 'select',
      motion: 'select',
      decorative: 'switch',
      alt: 'textarea',
    });
    expect(kinds('gallery')).toMatchObject({ pictures: 'textarea', shape: 'select' });
    expect(kinds('feature')).toMatchObject({ icon: 'select', title: 'text', level: 'number' });
  });

  it('gives every style property a control', () => {
    const properties = Object.keys(styleDeclSchema.shape) as StyleProperty[];
    const specs = styleFieldSpecs(properties);
    expect(Object.fromEntries(specs.map((spec) => [spec.name, spec.kind]))).toEqual({
      color: 'colour',
      backgroundColor: 'colour',
      fontFamily: 'select',
      fontSize: 'select',
      fontWeight: 'select',
      textAlign: 'select',
      padding: 'token',
      paddingBlock: 'token',
      paddingInline: 'token',
      gap: 'token',
      borderRadius: 'token',
      maxWidth: 'select',
      span: 'number',
      hidden: 'switch',
    });
    for (const spec of specs) expect(spec.optional, spec.name).toBe(true);
  });
});
