import { clipsPlay } from '../../art/snail/motion';
import {
  type ClipName,
  clipUrl,
  frameSize,
  pictureSize,
  type SheetId,
  sheetUrl,
  type SnailPicture,
  stillUrl,
} from '../../art/snail/snailMoves';
import type { WalkerLook } from './snailPen';

/**
 * The pictures of the snail on the painting, loaded once: the sheets seen from above, the still
 * pictures and the clips (a video each, played while the snail shows it and drawn frame by frame).
 */
const images = new Map<string, HTMLImageElement>();
const videos = new Map<ClipName, HTMLVideoElement>();
/** The clip playing now, and the move it plays for. */
let playing: { clip: ClipName; step: string } | null = null;

function image(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined' || !url) return null;
  let found = images.get(url);
  if (!found) {
    found = new Image();
    found.src = url;
    images.set(url, found);
  }
  return found;
}

function video(clip: ClipName): HTMLVideoElement | null {
  if (typeof document === 'undefined' || !clipsPlay()) return null;
  let found = videos.get(clip);
  if (!found) {
    found = document.createElement('video');
    found.muted = true;
    found.playsInline = true;
    found.preload = 'auto';
    found.src = clipUrl(clip);
    videos.set(clip, found);
  }
  return found;
}

/** Loads what the snail shows on the painting before it needs it. */
export function loadPenPictures(): void {
  for (const sheet of ['04', '05'] as const) image(sheetUrl(sheet));
  for (const clip of ['think', 'paint', 'happy'] as const) {
    video(clip);
    image(stillUrl({ clip }));
  }
  for (const still of [
    'facingRight',
    'facingDownRight',
    'facingDown',
    'facingDownLeft',
    'facingUpLeft',
    'facingUp',
    'facingUpRight',
    'inShell',
  ] as const) {
    image(stillUrl({ still }));
  }
}

/** Stops the clip playing on the painting (the snail is gone). */
export function stopPenClip(): void {
  if (playing) videos.get(playing.clip)?.pause();
  playing = null;
}

export interface PenPicture {
  image: CanvasImageSource;
  source: { x: number; y: number; size: number };
}

function still(picture: SnailPicture): PenPicture | null {
  const found = image(stillUrl(picture));
  return found ? { image: found, source: { x: 0, y: 0, size: pictureSize } } : null;
}

/**
 * The picture to draw for what the snail shows now: a frame of a sheet, the current frame of a
 * playing clip, or a still picture (also while a clip is not ready, or cannot play).
 */
export function penPicture(look: WalkerLook): PenPicture | null {
  if (look.kind === 'top') {
    const sheet = image(sheetUrl(look.frame.sheet as SheetId));
    if (!sheet) return null;
    stopPenClip();
    return {
      image: sheet,
      source: {
        x: (look.frame.cell % 4) * frameSize,
        y: Math.floor(look.frame.cell / 4) * frameSize,
        size: frameSize,
      },
    };
  }
  if (look.kind === 'still') {
    stopPenClip();
    return still(look.picture);
  }
  const clip = look.picture.clip;
  const player = video(clip);
  if (!player) return still(look.picture);
  if (playing?.clip !== clip || playing.step !== look.step) {
    stopPenClip();
    playing = { clip, step: look.step };
    player.loop = look.loop;
    player.currentTime = 0;
    void player.play().catch(() => undefined);
  }
  // HAVE_CURRENT_DATA: a frame to draw.
  if (player.readyState < 2) return still(look.picture);
  return { image: player, source: { x: 0, y: 0, size: pictureSize } };
}
