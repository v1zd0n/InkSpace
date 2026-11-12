import { emptySketch } from '@ssb/sketch';
import { describe, expect, it } from 'vitest';

import { lowestDrawn, moreRoom, roomBelow, sheetHeight } from './sheetRoom';

describe('the room of the sketch sheet', () => {
  const sketch = { ...emptySketch(), height: 600 };

  it('lies over the page with room to draw under it', () => {
    expect(sheetHeight(sketch, 900)).toBe(900 + roomBelow);
    expect(sheetHeight({ ...sketch, height: 2000 }, 900)).toBe(2000);
  });

  it('grows by itself as people draw further down', () => {
    const drawn = {
      ...sketch,
      strokes: [{ id: 's', pointer: 'pen' as const, points: [[10, 1700, 0, 0.5] as const] }],
      shapes: [],
    };
    expect(lowestDrawn(drawn)).toBe(1700);
    expect(sheetHeight(drawn, 900)).toBe(1700 + roomBelow);
    const shaped = {
      ...sketch,
      shapes: [{ id: 'h', kind: 'heading', x: 0, y: 2000, width: 400, height: 80 }],
    } as unknown as typeof sketch;
    expect(sheetHeight(shaped, 900)).toBe(2080 + roomBelow);
  });

  it('adds the room people ask for', () => {
    expect(sheetHeight(sketch, 900, moreRoom)).toBe(900 + roomBelow + moreRoom);
    expect(sheetHeight(sketch, 900, -50)).toBe(900 + roomBelow);
  });
});
