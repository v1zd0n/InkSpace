import type { PaintOp } from '@ssb/paint';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../test/fakeCanvas';
import { LayerBook, opsSteps, paintOrder } from './paintSync';

let uninstall: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
});
afterEach(() => uninstall());

const dot = (x: number, y: number): PaintOp => ({ kind: 'dot', x, y, radius: 1, color: '#1d6fb8' });
const alphaAt = (canvas: HTMLCanvasElement, x: number, y: number) =>
  canvas.getContext('2d')!.getImageData(x, y, 1, 1).data[3];

describe('opsSteps', () => {
  it('sends drawing instructions in steps small enough for a message', () => {
    expect(opsSteps([])).toEqual([]);
    const many = Array.from({ length: 4500 }, (_value, index) => dot(index % 100, 1));
    expect(opsSteps(many).map((step) => (step.kind === 'paint-ops' ? step.ops.length : 0))).toEqual(
      [2000, 2000, 500],
    );
    const long: PaintOp = {
      kind: 'stroke',
      points: Array.from({ length: 4000 }, (_value, index) => ({ x: index, y: index })),
      width: 4,
      color: '#000000',
      cap: 'round',
    };
    for (const step of opsSteps([long, long, long, long])) {
      expect(JSON.stringify(step).length).toBeLessThan(400_000);
    }
    expect(opsSteps([long, long, long, long]).length).toBeGreaterThan(1);
  });
});

describe('paintOrder', () => {
  it('puts the owner at the bottom, then the guests who came, as the room lists them', () => {
    const person = (id: string, role: 'owner' | 'guest', status: 'joined' | 'invited') => ({
      id,
      role,
      status,
      username: id,
      displayName: id,
      avatarPath: null,
      color: '#000000',
    });
    expect(
      paintOrder({
        members: [
          person('boris', 'guest', 'joined'),
          person('owner', 'owner', 'joined'),
          person('vera', 'guest', 'invited'),
          person('ana', 'guest', 'joined'),
        ],
      }),
    ).toEqual(['owner', 'boris', 'ana']);
  });
});

describe('LayerBook', () => {
  it("draws each person's steps on their layer, in their order, a picture before what follows", async () => {
    const picture = document.createElement('canvas');
    picture.width = 10;
    picture.height = 10;
    picture.getContext('2d')!.fillRect(0, 0, 10, 10);
    let changes = 0;
    const book = new LayerBook(
      40,
      30,
      () => new Promise((resolve) => setTimeout(() => resolve(picture), 20)),
      () => (changes += 1),
    );
    void book.apply('ana', {
      kind: 'paint-patch',
      box: { x: 0, y: 0, width: 10, height: 10 },
      path: 'p',
    });
    // Drawn after the picture, which takes a while: not wiped by it.
    void book.apply('ana', { kind: 'paint-ops', ops: [dot(5, 5)] });
    void book.apply('boris', { kind: 'paint-ops', ops: [dot(20, 20)] });
    await book.idle();
    expect(alphaAt(book.canvas('ana'), 5, 5)).toBe(255);
    expect(alphaAt(book.canvas('ana'), 20, 20)).toBe(0);
    expect(alphaAt(book.canvas('boris'), 20, 20)).toBe(255);
    expect(changes).toBe(3);

    await book.apply('ana', { kind: 'paint-clear' });
    expect(alphaAt(book.canvas('ana'), 5, 5)).toBe(0);
  });

  it('shows what someone paints right now until it is cleared, and grows for a bigger page', async () => {
    const book = new LayerBook(
      20,
      20,
      () => Promise.resolve(null),
      () => undefined,
    );
    book.paintPreview('ana', [dot(3, 3)]);
    expect(alphaAt(book.preview('ana'), 3, 3)).toBe(255);
    book.clearPreview('ana');
    expect(alphaAt(book.preview('ana'), 3, 3)).toBe(0);

    await book.apply('ana', { kind: 'paint-ops', ops: [dot(4, 4)] });
    await book.apply('ana', {
      kind: 'paint-patch',
      box: { x: 10, y: 30, width: 5, height: 5 },
      path: 'x',
    });
    expect(book.canvas('ana').height).toBe(35);
    expect(alphaAt(book.canvas('ana'), 4, 4)).toBe(255);
  });
});
