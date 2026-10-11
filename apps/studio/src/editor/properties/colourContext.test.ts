import { newBlock } from '@ssb/blocks';
import { createPage, defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { blockColours, colourOf, shownColour } from './colourContext';

const section = newBlock('section', {
  id: 'about',
  style: { base: { backgroundColor: '#000000', color: 'token:background' } },
  children: [
    newBlock('heading', { id: 'title', style: { mobile: { color: '#ff0000' } } }),
    newBlock('text', { id: 'intro', style: { base: { backgroundColor: 'token:accent' } } }),
  ],
});
const page = createPage({ id: 'home', slug: '', title: 'Начало', children: [section] });
const plain = createPage({
  id: 'plain',
  slug: 'plain',
  title: 'Просто',
  children: [newBlock('heading', { id: 'alone' })],
});

describe('colourOf', () => {
  it('turns theme colours and codes into #rrggbb', () => {
    expect(colourOf(defaultTokens, 'token:primary')).toBe('#1d4ed8');
    expect(colourOf(defaultTokens, '#ABCDEF')).toBe('#abcdef');
    expect(colourOf(defaultTokens, 'token:space-2')).toBeUndefined();
    expect(colourOf(defaultTokens, undefined)).toBeUndefined();
  });
});

describe('shownColour', () => {
  it('takes the block’s own colour for the view first', () => {
    expect(shownColour(page, 'title', 'mobile', 'color', defaultTokens)).toBe('#ff0000');
  });

  it('inherits from the nearest ancestor, then from the theme', () => {
    expect(shownColour(page, 'title', 'base', 'color', defaultTokens)).toBe('#ffffff');
    expect(shownColour(page, 'title', 'base', 'backgroundColor', defaultTokens)).toBe('#000000');
    expect(shownColour(plain, 'alone', 'base', 'color', defaultTokens)).toBe('#1a1d21');
    expect(shownColour(plain, 'alone', 'base', 'backgroundColor', defaultTokens)).toBe('#ffffff');
  });

  it('can leave the block itself out, for the colour it shows without a value', () => {
    expect(
      shownColour(page, 'intro', 'base', 'backgroundColor', defaultTokens, { includeSelf: false }),
    ).toBe('#000000');
  });
});

describe('blockColours', () => {
  it('reads text against the background under it, and a background against its text', () => {
    const colours = blockColours(page, 'intro', 'base', defaultTokens);
    expect(colours.partner('color')).toEqual({ colour: '#b45309', role: 'text' });
    expect(colours.partner('backgroundColor')).toEqual({ colour: '#ffffff', role: 'background' });
    expect(colours.fallback('color')).toBe('#ffffff');
    expect(colours.fallback('backgroundColor')).toBe('#000000');
  });

  it('shows the own colour of the block from a wider view when this view has none', () => {
    const phone = blockColours(page, 'intro', 'mobile', defaultTokens);
    expect(phone.fallback('backgroundColor')).toBe('#b45309');
  });
});
