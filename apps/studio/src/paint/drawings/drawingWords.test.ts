import { describe, expect, it } from 'vitest';

import { colourFromWords, drawingChangeFromWords, namedDrawing } from './drawingWords';

const drawings = [
  { id: 'r1', name: 'Ракета' },
  { id: 'c1', name: 'Котка' },
];

describe('changes of drawings in words', () => {
  it('does not apply a named website change to the selected painting', () => {
    for (const text of [
      'премести хедъра наляво',
      'оцвети бутона в синьо',
      'make the heading bigger',
    ])
      expect(drawingChangeFromWords(text, drawings)).toBeNull();
  });
  it('reads moves, with a bigger step for "much"', () => {
    expect(drawingChangeFromWords('премести ракетата наляво', drawings)).toEqual({
      change: 'left',
      amount: 80,
      target: 'r1',
    });
    expect(drawingChangeFromWords('move the cat right a lot', drawings)).toEqual({
      change: 'right',
      amount: 240,
    });
    expect(drawingChangeFromWords('мести котката надолу', drawings)).toMatchObject({
      change: 'down',
      target: 'c1',
    });
  });

  it('reads sizes, turns, colours and removing', () => {
    expect(drawingChangeFromWords('направи котката по-голяма', drawings)).toMatchObject({
      change: 'bigger',
      target: 'c1',
    });
    expect(drawingChangeFromWords('make it smaller', drawings)).toEqual({
      change: 'smaller',
      amount: 1.3,
    });
    expect(drawingChangeFromWords('завърти ракетата на 45 градуса', drawings)).toEqual({
      change: 'rotate',
      amount: 45,
      target: 'r1',
    });
    expect(drawingChangeFromWords('оцвети котката в синьо', drawings)).toEqual({
      change: 'recolor',
      color: '#1d4ed8',
      target: 'c1',
    });
    expect(drawingChangeFromWords('изтрий ракетата', drawings)).toEqual({
      change: 'remove',
      target: 'r1',
    });
  });

  it('leaves everything else to the assistant', () => {
    expect(drawingChangeFromWords('нарисувай ракета', drawings)).toBeNull();
    expect(drawingChangeFromWords('изтрий долната част', drawings)).toBeNull();
    expect(drawingChangeFromWords('премести ракетата наляво', [])).toBeNull();
    expect(drawingChangeFromWords('нарисувай по-голяма ракета', drawings)).toBeNull();
    expect(drawingChangeFromWords('направи очите на котката по-големи', drawings)).toBeNull();
    expect(drawingChangeFromWords('оцвети котката в синьо и добави шапка', drawings)).toBeNull();
  });

  it('finds colours and drawings by their words', () => {
    expect(colourFromWords('в червено')).toBe('#e63946');
    expect(colourFromWords('в цвят')).toBeNull();
    expect(namedDrawing('котенцето', drawings)?.id).toBe('c1');
    expect(namedDrawing('кон', drawings)).toBeNull();
    expect(namedDrawing('котката', drawings)?.id).toBe('c1');
  });
});
