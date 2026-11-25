import { afterEach, describe, expect, it, vi } from 'vitest';

import { frameSize, pictureSize } from '../../art/snail/snailMoves';
import { loadPenPictures, penPicture, stopPenClip } from './penPictures';

describe('the pictures of the snail on the painting', () => {
  afterEach(() => {
    stopPenClip();
    vi.restoreAllMocks();
  });

  it('cuts a frame seen from above out of its sheet', () => {
    const picture = penPicture({ kind: 'top', frame: { sheet: '04', cell: 9 } })!;
    expect(picture.image).toBeInstanceOf(HTMLImageElement);
    expect((picture.image as HTMLImageElement).src).toContain('snail-04');
    expect(picture.source).toEqual({ x: frameSize, y: 2 * frameSize, size: frameSize });
  });

  it('draws a still picture whole', () => {
    const picture = penPicture({ kind: 'still', picture: { still: 'inShell' } })!;
    expect((picture.image as HTMLImageElement).src).toContain('inShell');
    expect(picture.source).toEqual({ x: 0, y: 0, size: pictureSize });
  });

  it('plays a clip, drawing its still frame until a frame of it is ready', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    loadPenPictures();
    const look = {
      kind: 'clip',
      picture: { clip: 'think' },
      ms: 0,
      loop: true,
      step: 'a',
    } as const;
    const picture = penPicture(look)!;
    expect(play).toHaveBeenCalledTimes(1);
    expect((picture.image as HTMLImageElement).src).toContain('think');
    expect(picture.image).toBeInstanceOf(HTMLImageElement);
    // The same move goes on playing; a new move starts it again.
    penPicture(look);
    expect(play).toHaveBeenCalledTimes(1);
    penPicture({ ...look, step: 'b' });
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('draws the still frame where the clips cannot play', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('');
    const picture = penPicture({
      kind: 'clip',
      picture: { clip: 'happy' },
      ms: 0,
      loop: false,
      step: 'c',
    })!;
    expect(picture.image).toBeInstanceOf(HTMLImageElement);
    expect((picture.image as HTMLImageElement).src).toContain('happy');
  });
});
