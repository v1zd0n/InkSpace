import { describe, expect, it } from 'vitest';

import type { PaintOptions } from '../PaintEngine';
import {
  biggestSize,
  changeOptions,
  nextSize,
  normalise,
  paintCommandFromWords,
  shadeColour,
  smallestSize,
} from './paintCommands';

const options: PaintOptions = {
  tool: 'hand',
  brush: 'pen',
  line: 'straight',
  shape: 'circle',
  filled: false,
  paint: { color: '#2a2522', size: 10, opacity: 1 },
  symmetry: false,
  font: 'serif',
};

describe('short paint commands in words', () => {
  it('drops filler words, punctuation and capitals', () => {
    expect(normalise('  Смени на Червено, моля! ')).toBe('червено');
    expect(normalise('Make it thicker please.')).toBe('thicker');
  });

  it('hears a colour alone, in Bulgarian or English', () => {
    expect(paintCommandFromWords('червено')).toEqual({ kind: 'colour', colour: '#e63946' });
    expect(paintCommandFromWords('Синия цвят')).toEqual({ kind: 'colour', colour: '#1d4ed8' });
    expect(paintCommandFromWords('зелена')).toEqual({ kind: 'colour', colour: '#2a9d8f' });
    expect(paintCommandFromWords('бяло')).toEqual({ kind: 'colour', colour: '#ffffff' });
    expect(paintCommandFromWords('colour red')).toEqual({ kind: 'colour', colour: '#e63946' });
    expect(paintCommandFromWords('по-светло')).toEqual({ kind: 'shade', step: 1 });
    expect(paintCommandFromWords('по-тъмно')).toEqual({ kind: 'shade', step: -1 });
    expect(paintCommandFromWords('предишния цвят')).toEqual({ kind: 'previousColour' });
  });

  it('hears English colours that speech recognition in Bulgarian spelt in Cyrillic', () => {
    expect(paintCommandFromWords('блу')).toEqual({ kind: 'colour', colour: '#1d4ed8' });
    expect(paintCommandFromWords('Грийн!')).toEqual({ kind: 'colour', colour: '#2a9d8f' });
    expect(paintCommandFromWords('йелоу')).toEqual({ kind: 'colour', colour: '#f4c430' });
    expect(paintCommandFromWords('ред')).toEqual({ kind: 'colour', colour: '#e63946' });
    expect(paintCommandFromWords('уайт')).toEqual({ kind: 'colour', colour: '#ffffff' });
    expect(paintCommandFromWords('пинк')).toEqual({ kind: 'colour', colour: '#ff69b4' });
    // Only the whole word: "редакция" is no colour.
    expect(paintCommandFromWords('редакция')).toBeNull();
  });

  it('hears the size, the see-through and the brush', () => {
    expect(paintCommandFromWords('по-дебело')).toEqual({ kind: 'size', step: 1 });
    expect(paintCommandFromWords('по-тънка линия')).toEqual({ kind: 'size', step: -1 });
    expect(paintCommandFromWords('размер 20')).toEqual({ kind: 'sizeTo', size: 20 });
    expect(paintCommandFromWords('500 пиксела')).toEqual({ kind: 'sizeTo', size: biggestSize });
    expect(paintCommandFromWords('най-тънко')).toEqual({ kind: 'sizeTo', size: smallestSize });
    expect(paintCommandFromWords('по-прозрачно')).toEqual({ kind: 'opacity', step: -1 });
    expect(paintCommandFromWords('маркер')).toEqual({ kind: 'brush', brush: 'marker' });
    expect(paintCommandFromWords('use pencil')).toEqual({ kind: 'brush', brush: 'pencil' });
  });

  it('hears the tools, the hand and the rest', () => {
    expect(paintCommandFromWords('гума')).toEqual({ kind: 'tool', tool: 'eraser' });
    expect(paintCommandFromWords('кофа')).toEqual({ kind: 'tool', tool: 'fill' });
    expect(paintCommandFromWords('линия')).toEqual({ kind: 'tool', tool: 'line' });
    expect(paintCommandFromWords('пауза')).toEqual({ kind: 'hand', action: 'pause' });
    expect(paintCommandFromWords('продължи')).toEqual({ kind: 'hand', action: 'resume' });
    expect(paintCommandFromWords('с пръст')).toEqual({ kind: 'hand', action: 'point' });
    expect(paintCommandFromWords('покажи цветовете')).toEqual({ kind: 'hand', action: 'wheel' });
    expect(paintCommandFromWords('без симетрия')).toEqual({ kind: 'symmetry', on: false });
    expect(paintCommandFromWords('какъв е цветът')).toEqual({ kind: 'describe' });
  });

  it('leaves longer requests to the drawings and the assistant', () => {
    expect(paintCommandFromWords('оцвети котката в червено')).toBeNull();
    expect(paintCommandFromWords('нарисувай котка')).toBeNull();
    expect(paintCommandFromWords('рисувай')).toBeNull();
    expect(paintCommandFromWords('направи заглавието по-голямо')).toBeNull();
    expect(paintCommandFromWords('')).toBeNull();
    expect(paintCommandFromWords('здравей')).toBeNull();
  });
});

describe('what a command changes', () => {
  it('makes the brush half again as thick or a third thinner, within the slider', () => {
    expect(nextSize(10, 1)).toBe(15);
    expect(nextSize(2, 1)).toBe(4);
    expect(nextSize(10, -1)).toBe(7);
    expect(nextSize(1, -1)).toBe(1);
    expect(nextSize(70, 1)).toBe(biggestSize);
  });

  it('mixes a colour towards white or black', () => {
    expect(shadeColour('#000000', 1)).toBe('#404040');
    expect(shadeColour('#ffffff', -1)).toBe('#bfbfbf');
  });

  it('changes the options, and nothing for a command that is not about them', () => {
    expect(changeOptions(options, { kind: 'colour', colour: '#ff0000' }, null)?.paint.color).toBe(
      '#ff0000',
    );
    expect(changeOptions(options, { kind: 'previousColour' }, null)).toBeNull();
    expect(changeOptions(options, { kind: 'previousColour' }, '#00ff00')?.paint.color).toBe(
      '#00ff00',
    );
    expect(changeOptions(options, { kind: 'sizeTo', size: 30 }, null)?.paint.size).toBe(30);
    expect(changeOptions(options, { kind: 'opacity', step: -1 }, null)?.paint.opacity).toBe(0.8);
    // A brush keeps the hand painting; with another tool the brush tool comes.
    expect(changeOptions(options, { kind: 'brush', brush: 'neon' }, null)).toMatchObject({
      brush: 'neon',
      tool: 'hand',
    });
    expect(
      changeOptions({ ...options, tool: 'eraser' }, { kind: 'brush', brush: 'neon' }, null)?.tool,
    ).toBe('brush');
    expect(changeOptions(options, { kind: 'tool', tool: 'fill' }, null)?.tool).toBe('fill');
    expect(changeOptions(options, { kind: 'symmetry', on: true }, null)?.symmetry).toBe(true);
    expect(changeOptions(options, { kind: 'hand', action: 'pause' }, null)).toBeNull();
  });
});
