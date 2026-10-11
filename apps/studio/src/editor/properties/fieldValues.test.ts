import { styleDeclSchema } from '@ssb/schema';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { fieldSpec } from './controls';
import {
  checkField,
  inputText,
  issueProblem,
  parseInput,
  sameValue,
  styleValueAt,
  styleValueToStore,
} from './fieldValues';

const heading = fieldSpec('text', z.string().min(1).max(200));
const caption = fieldSpec('caption', z.string().max(300).optional());
const level = fieldSpec('level', z.number().int().min(1).max(6));
const span = fieldSpec('span', styleDeclSchema.shape.span);
const href = fieldSpec('href', z.string().max(2048).meta({ control: 'url' }));
const colour = fieldSpec('color', styleDeclSchema.shape.color);

describe('inputText and parseInput', () => {
  it('shows missing values as an empty field', () => {
    expect(inputText(undefined)).toBe('');
    expect(inputText(null)).toBe('');
    expect(inputText(3)).toBe('3');
    expect(inputText('Здравей')).toBe('Здравей');
  });

  it('keeps text exactly as typed, spaces included', () => {
    expect(parseInput(heading, 'Моята ')).toBe('Моята ');
    expect(parseInput(heading, '')).toBe('');
  });

  it('removes an optional value when its field is cleared', () => {
    expect(parseInput(caption, '')).toBeUndefined();
    expect(parseInput(caption, '   ')).toBeUndefined();
    expect(parseInput(span, '')).toBeUndefined();
  });

  it('reads numbers, and an empty required number is not a number', () => {
    expect(parseInput(level, '3')).toBe(3);
    expect(parseInput(level, '')).toBeNaN();
  });
});

describe('checkField', () => {
  it('accepts valid values', () => {
    expect(checkField(heading, 'Моята история')).toBeNull();
    expect(checkField(caption, undefined)).toBeNull();
    expect(checkField(level, 6)).toBeNull();
    expect(checkField(colour, 'token:primary')).toBeNull();
    expect(checkField(colour, '#1d4ed8')).toBeNull();
  });

  it('explains empty, too long and missing values', () => {
    expect(checkField(heading, '')).toEqual({ code: 'required' });
    expect(checkField(heading, 'а'.repeat(201))).toEqual({ code: 'tooLong', count: 200 });
    expect(checkField(level, undefined)).toEqual({ code: 'required' });
    expect(checkField(fieldSpec('pin', z.string().min(4)), 'ab')).toEqual({
      code: 'tooShort',
      count: 4,
    });
  });

  it('explains numbers that are out of range, not whole or not numbers', () => {
    expect(checkField(level, 0)).toEqual({ code: 'tooSmall', min: 1 });
    expect(checkField(level, 7)).toEqual({ code: 'tooBig', max: 6 });
    expect(checkField(level, 2.5)).toEqual({ code: 'wholeNumber' });
    expect(checkField(level, Number.NaN)).toEqual({ code: 'number' });
  });

  it('explains wrong formats, unknown options and refused values', () => {
    const anchor = fieldSpec(
      'anchor',
      z
        .string()
        .regex(/^[a-z]+$/)
        .refine((value) => value !== 'main'),
    );
    expect(checkField(anchor, 'За мен')).toEqual({ code: 'format' });
    expect(checkField(anchor, 'main')).toEqual({ code: 'notAllowed' });
    expect(checkField(fieldSpec('variant', z.enum(['a', 'b'])), 'c')).toEqual({ code: 'option' });
    expect(checkField(colour, 'red')).toEqual({ code: 'colour' });
  });

  it('refuses links that would not work on the published site', () => {
    expect(checkField(href, 'javascript:alert(1)')).toEqual({ code: 'unsafeUrl' });
    expect(checkField(href, 'https://primer.bg')).toBeNull();
    expect(checkField(href, '#kontakt')).toBeNull();
    expect(checkField(href, '')).toBeNull();
  });

  it('falls back to a general message', () => {
    expect(issueProblem(undefined, heading)).toEqual({ code: 'invalid' });
    expect(checkField(heading, 5)).toEqual({ code: 'invalid' });
  });
});

describe('sameValue', () => {
  it('compares values and equal objects', () => {
    expect(sameValue('a', 'a')).toBe(true);
    expect(sameValue(undefined, undefined)).toBe(true);
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1 })).toBe(true);
    expect(sameValue('a', 'b')).toBe(false);
    expect(sameValue(undefined, '')).toBe(false);
  });
});

describe('styleValueAt', () => {
  const style = {
    base: { color: 'token:primary', span: 4 },
    tablet: { fontSize: 'lg' as const },
    mobile: { color: '#000000' },
  };

  it('takes the value of the view itself first', () => {
    expect(styleValueAt(style, 'mobile', 'color')).toEqual({ value: '#000000', from: 'mobile' });
    expect(styleValueAt(style, 'tablet', 'fontSize')).toEqual({ value: 'lg', from: 'tablet' });
  });

  it('inherits from wider views: desktop to tablet to phone', () => {
    expect(styleValueAt(style, 'tablet', 'color')).toEqual({
      value: 'token:primary',
      from: 'base',
    });
    expect(styleValueAt(style, 'mobile', 'fontSize')).toEqual({ value: 'lg', from: 'tablet' });
    expect(styleValueAt(style, 'base', 'fontSize')).toEqual({ value: undefined, from: null });
  });

  it('does not give phones the column width of wider views', () => {
    expect(styleValueAt(style, 'tablet', 'span')).toEqual({ value: 4, from: 'base' });
    expect(styleValueAt(style, 'mobile', 'span')).toEqual({ value: undefined, from: null });
  });
});

describe('styleValueToStore', () => {
  const style = { base: { hidden: true, color: 'token:primary' } };

  it('stores values that differ from what the view inherits', () => {
    expect(styleValueToStore(style, 'tablet', 'color', '#000000')).toBe('#000000');
    expect(styleValueToStore(style, 'tablet', 'hidden', false)).toBe(false);
    expect(styleValueToStore({}, 'base', 'hidden', true)).toBe(true);
  });

  it('stores nothing for a value the view already inherits', () => {
    expect(styleValueToStore(style, 'tablet', 'color', 'token:primary')).toBeUndefined();
    expect(styleValueToStore(style, 'mobile', 'hidden', true)).toBeUndefined();
  });

  it('stores nothing for "not hidden" where nothing hides the block', () => {
    expect(styleValueToStore({}, 'base', 'hidden', false)).toBeUndefined();
    expect(styleValueToStore(style, 'base', 'hidden', false)).toBeUndefined();
  });

  it('ignores the value of the view itself when it looks at what is inherited', () => {
    const phone = { base: { span: 6 }, mobile: { span: 12 } };
    expect(styleValueToStore(phone, 'mobile', 'span', 6)).toBe(6);
    expect(styleValueToStore(phone, 'tablet', 'span', 6)).toBeUndefined();
  });
});
