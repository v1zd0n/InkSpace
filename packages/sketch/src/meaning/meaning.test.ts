import { registry, type SketchShape, type SketchSignature } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import type { Primitive } from '../recognize/classify.js';
import type { Box } from '../types.js';
import { interpret, paletteMarks, type SketchMark, sketchShapeOf } from './engine.js';
import {
  gapBetween,
  isAbove,
  isAligned,
  isInside,
  isLeftOf,
  isSameSize,
  overlaps,
  sharesSpan,
} from './relations.js';

const sheet = { width: 1280, height: 1800 };

const kindOf: Record<SketchShape, Primitive['kind']> = {
  rectangle: 'rectangle',
  circle: 'circle',
  line: 'line',
  'thick-line': 'line',
  underline: 'line',
  x: 'x',
  zigzag: 'zigzag',
  triangle: 'triangle',
  checkmark: 'check',
  hamburger: 'hamburger',
};

function mark(kind: Primitive['kind'], box: Box, confidence = 0.9): SketchMark {
  return { kind, box, confidence, alternatives: [], strokeIds: [] };
}

const inner = (box: Box): Box => ({
  x: box.x + box.width * 0.2,
  y: box.y + box.height * 0.2,
  width: box.width * 0.6,
  height: box.height * 0.6,
});

function baseSize(signature: SketchSignature): { width: number; height: number } {
  if (signature.shape === 'thick-line' || signature.shape === 'underline') {
    return { width: 400, height: 4 };
  }
  let width = 480;
  if (signature.fullWidth) width = 1180;
  else if (signature.size === 'large') width = 900;
  else if (signature.size === 'small') width = 200;
  if (signature.aspect === 'wide') {
    return { width, height: Math.min(width / 4, signature.size === 'small' ? 60 : 300) };
  }
  if (signature.aspect === 'tall') return { width, height: width * 2 };
  if (signature.aspect === 'square' || signature.shape === 'circle') {
    return { width: Math.min(width, 200), height: Math.min(width, 200) };
  }
  return { width, height: Math.min(width / 2, 300) };
}

/** Marks drawn the way a signature describes, plus what is needed around them. */
function marksFor(signature: SketchSignature): { marks: SketchMark[]; main: SketchMark } {
  let y = 600;
  if (signature.position === 'bottom') y = 1400;
  if (signature.position === 'top') y = 40;
  const box = { x: 50, y, ...baseSize(signature) };
  const main = mark(kindOf[signature.shape], box);
  const marks = [main];
  if (signature.contains) marks.push(mark(kindOf[signature.contains], inner(box)));
  if (signature.shape === 'underline') {
    marks.push(mark('zigzag', { x: box.x, y: box.y - 40, width: box.width, height: 25 }));
  }
  // Something else on the page, so "top" and "bottom" mean something.
  if (signature.position === 'bottom') {
    marks.push(mark('zigzag', { x: 50, y: 40, width: 300, height: 25 }));
  }
  if (signature.position === 'top') {
    marks.push(mark('zigzag', { x: 50, y: 1400, width: 300, height: 25 }));
  }
  return { marks, main };
}

describe('relations', () => {
  const big = { x: 0, y: 0, width: 400, height: 300 };
  const small = { x: 50, y: 50, width: 100, height: 100 };

  it('tell inside, overlapping, above, left of, aligned and same size apart', () => {
    expect(isInside(small, big)).toBe(true);
    expect(isInside(big, small)).toBe(false);
    expect(isInside({ x: 10, y: 150, width: 300, height: 0 }, big)).toBe(true);
    expect(overlaps(big, { x: 350, y: 250, width: 100, height: 100 })).toBe(true);
    expect(overlaps(big, small)).toBe(false);
    expect(isAbove(big, { x: 0, y: 305, width: 10, height: 10 })).toBe(true);
    expect(isLeftOf(small, { x: 160, y: 0, width: 10, height: 10 })).toBe(true);
    expect(sharesSpan(big, small, 'x')).toBe(true);
    expect(isAligned(small, { x: 55, y: 400, width: 300, height: 20 }, 'x')).toBe(true);
    expect(isAligned(small, { x: 500, y: 400, width: 30, height: 20 }, 'x')).toBe(false);
    expect(isSameSize(small, { x: 300, y: 0, width: 110, height: 95 })).toBe(true);
    expect(isSameSize(small, big)).toBe(false);
    expect(gapBetween(small, { x: 200, y: 50, width: 10, height: 10 })).toBe(50);
  });
});

describe('meaning rules from the block signatures', () => {
  const rows = registry
    .all()
    .flatMap((definition) =>
      definition.sketch.map((signature) => ({ type: definition.type, signature })),
    );

  it('has rules for the blocks people draw', () => {
    expect(new Set(rows.map((row) => row.type))).toEqual(
      new Set([
        'button',
        'contact-form',
        'footer',
        'heading',
        'image',
        'navigation',
        'section',
        'text',
        'video',
      ]),
    );
  });

  for (const { type, signature } of rows) {
    const parts = [
      signature.shape,
      signature.contains && `with ${signature.contains}`,
      signature.size,
      signature.aspect,
      signature.position,
      signature.fullWidth && 'full width',
    ];
    it(`${parts.filter(Boolean).join(', ')} → ${type}`, () => {
      const { marks, main } = marksFor(signature);
      const { candidates } = interpret(marks, registry, sheet);
      const found = candidates.find((candidate) => candidate.marks.includes(main));
      expect(found?.type).toBe(type);
      expect(found!.confidence).toBeGreaterThan(0.2);
    });
  }
});

describe('interpret', () => {
  it('reads a whole sketch in reading order and keeps alternatives', () => {
    const title = mark('line', { x: 60, y: 40, width: 400, height: 6 });
    const photo = mark('rectangle', { x: 60, y: 100, width: 500, height: 300 });
    const cross = mark('x', inner(photo.box));
    const words = mark('zigzag', { x: 620, y: 120, width: 500, height: 30 });
    const button = mark('rectangle', { x: 620, y: 200, width: 200, height: 60 });
    const { candidates, ignored } = interpret(
      [button, words, cross, photo, title],
      registry,
      sheet,
    );

    expect(candidates.map((candidate) => candidate.type)).toEqual([
      'heading',
      'image',
      'text',
      'button',
    ]);
    expect(candidates[1]!.marks).toEqual([photo, cross]);
    expect(candidates[3]!.alternatives.length).toBeGreaterThan(0);
    expect(ignored).toEqual([]);
  });

  it('makes a box with a picture and text inside a section, not an image', () => {
    const box = mark('rectangle', { x: 40, y: 40, width: 1100, height: 600 });
    const photo = mark('rectangle', { x: 80, y: 80, width: 400, height: 300 });
    const cross = mark('x', inner(photo.box));
    const words = mark('zigzag', { x: 600, y: 100, width: 400, height: 30 });
    const types = interpret([box, photo, cross, words], registry, sheet).candidates.map(
      (candidate) => candidate.type,
    );
    expect(types).toEqual(['section', 'image', 'text']);
  });

  it('reads handwriting with a line under it as one heading', () => {
    const words = mark('zigzag', { x: 60, y: 100, width: 400, height: 30 });
    const line = mark('line', { x: 60, y: 150, width: 420, height: 5 });
    expect(sketchShapeOf(line, [words, line], sheet)).toBe('underline');
    const { candidates } = interpret([words, line], registry, sheet);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ type: 'heading', box: { x: 60, y: 100, height: 55 } });
  });

  it('tells a short line (a title) from one across the page', () => {
    const short = mark('line', { x: 0, y: 0, width: 300, height: 4 });
    const across = mark('line', { x: 0, y: 0, width: 1100, height: 4 });
    const upright = mark('line', { x: 0, y: 0, width: 4, height: 300 });
    expect(sketchShapeOf(short, [], sheet)).toBe('thick-line');
    expect(sketchShapeOf(across, [], sheet)).toBe('line');
    expect(sketchShapeOf(upright, [], sheet)).toBe('line');
  });

  it('leaves out marks no block fits, and less sure shapes give less sure blocks', () => {
    const line = mark('line', { x: 0, y: 0, width: 1100, height: 4 });
    expect(interpret([line], registry, sheet)).toEqual({ candidates: [], ignored: [line] });
    const words = { x: 0, y: 0, width: 400, height: 30 };
    const sure = interpret([mark('zigzag', words, 1)], registry, sheet);
    const unsure = interpret([mark('zigzag', words, 0.5)], registry, sheet);
    expect(unsure.candidates[0]!.confidence).toBeLessThan(sure.candidates[0]!.confidence);
  });

  it('turns every palette shape into the block of its legend symbol', () => {
    const cases = [
      ['box', 1180, 400, 'section'],
      ['image', 560, 360, 'image'],
      ['heading', 600, 40, 'heading'],
      ['text', 560, 120, 'text'],
      ['button', 220, 64, 'button'],
      ['circle', 96, 96, 'image'],
      ['video', 560, 320, 'video'],
      ['menu', 64, 48, 'navigation'],
    ] as const;
    for (const [kind, width, height, type] of cases) {
      const marks = paletteMarks({ id: kind, kind, x: 50, y: 50, width, height });
      const { candidates } = interpret(marks, registry, sheet);
      expect(
        candidates.map((candidate) => candidate.type),
        kind,
      ).toEqual([type]);
      // Chosen on purpose, so never "unsure".
      expect(candidates[0]!.confidence).toBe(1);
    }
  });
});
