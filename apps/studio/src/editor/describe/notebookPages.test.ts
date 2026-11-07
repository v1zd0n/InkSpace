import { describe, expect, it } from 'vitest';

import { chapterStart, notebookPages, turnByKey } from './notebookPages';

const counts = { page: 1, drawing: 14, tools: 5, gestures: 5, voice: 26, keys: 9 };

describe('the pages of the notebook', () => {
  it('split the long chapters into pages and keep the rest whole', () => {
    const pages = notebookPages(counts, { drawing: 6, voice: 10 });
    expect(pages.map((page) => `${page.chapter} ${page.part}/${page.parts}`)).toEqual([
      'page 1/1',
      'drawing 1/3',
      'drawing 2/3',
      'drawing 3/3',
      'tools 1/1',
      'gestures 1/1',
      'voice 1/3',
      'voice 2/3',
      'voice 3/3',
      'keys 1/1',
    ]);
    expect(pages[3]).toMatchObject({ from: 12, to: 14 });
    expect(pages[8]).toMatchObject({ from: 20, to: 26 });
    expect(pages[4]).toMatchObject({ from: 0, to: 5 });
  });

  it('keep a page for a chapter without items', () => {
    const pages = notebookPages({ ...counts, drawing: 0 }, { drawing: 6 });
    expect(pages.filter((page) => page.chapter === 'drawing')).toEqual([
      { chapter: 'drawing', part: 1, parts: 1, from: 0, to: 0 },
    ]);
  });

  it('find where each chapter starts', () => {
    const pages = notebookPages(counts, { drawing: 6, voice: 10 });
    expect(chapterStart(pages, 'page')).toBe(0);
    expect(chapterStart(pages, 'tools')).toBe(4);
    expect(chapterStart(pages, 'keys')).toBe(9);
  });
});

describe('turning the pages with the keyboard', () => {
  const plain = { ctrlKey: false };

  it('turns with Page Down and Page Up, and with the arrows where they are free', () => {
    expect(turnByKey('PageDown', plain, 2, 10, false)).toBe(3);
    expect(turnByKey('PageUp', plain, 2, 10, false)).toBe(1);
    expect(turnByKey('ArrowRight', plain, 2, 10, true)).toBe(3);
    expect(turnByKey('ArrowLeft', plain, 2, 10, true)).toBe(1);
    expect(turnByKey('ArrowRight', plain, 2, 10, false)).toBeNull();
  });

  it('goes to the first and the last page with Ctrl+Home and Ctrl+End', () => {
    expect(turnByKey('Home', { ctrlKey: true }, 5, 10, true)).toBe(0);
    expect(turnByKey('End', { ctrlKey: true }, 5, 10, true)).toBe(9);
    expect(turnByKey('Home', plain, 5, 10, true)).toBeNull();
  });

  it('does not turn past the covers, nor for other keys', () => {
    expect(turnByKey('PageUp', plain, 0, 10, true)).toBeNull();
    expect(turnByKey('PageDown', plain, 9, 10, true)).toBeNull();
    expect(turnByKey('End', { ctrlKey: true }, 9, 10, true)).toBeNull();
    expect(turnByKey('Enter', plain, 3, 10, true)).toBeNull();
  });
});
