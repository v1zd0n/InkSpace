import { afterEach, describe, expect, it } from 'vitest';

import { installFakeCanvas } from '../test/fakeCanvas';
import { avatarPicture, maxChosenBytes, squareCrop } from './avatarPicture';

let uninstall = () => undefined as void;

afterEach(() => uninstall());

const decoded = (width: number, height: number) => () =>
  Promise.resolve(Object.assign(document.createElement('canvas'), { width, height }));

describe('profile pictures', () => {
  it('takes the square in the middle of a picture', () => {
    expect(squareCrop(400, 300)).toEqual({ x: 50, y: 0, side: 300 });
    expect(squareCrop(200, 500)).toEqual({ x: 0, y: 150, side: 200 });
    expect(squareCrop(64, 64)).toEqual({ x: 0, y: 0, side: 64 });
  });

  it('makes a small square WebP of a chosen picture', async () => {
    uninstall = installFakeCanvas();
    const chosen = new Blob(['photo'], { type: 'image/jpeg' });
    const made = await avatarPicture(chosen, decoded(800, 600));
    expect(made?.type).toBe('image/webp');
  });

  it('refuses what is not a picture, is too big or cannot be read', async () => {
    uninstall = installFakeCanvas();
    expect(await avatarPicture(new Blob(['x'], { type: 'text/plain' }), decoded(1, 1))).toBeNull();
    const huge = new Blob([new Uint8Array(maxChosenBytes + 1)], { type: 'image/png' });
    expect(await avatarPicture(huge, decoded(1, 1))).toBeNull();
    const broken = () => Promise.reject(new Error('not a picture'));
    expect(await avatarPicture(new Blob(['x'], { type: 'image/png' }), broken)).toBeNull();
  });
});
