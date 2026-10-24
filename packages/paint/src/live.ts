import type { Point } from './types.js';

/**
 * What the camera and the microphone tell the paint mode: a mood read from the face, a gesture
 * of the hand, and the loudness of the voice. Everything is worked out in the browser; these are
 * the pure parts.
 */

export const moods = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'focused'] as const;
export type Mood = (typeof moods)[number];

/** The colour of each mood (neutral keeps the chosen colour), from the palette of the desk. */
export const moodColors: Record<Exclude<Mood, 'neutral'>, string> = {
  happy: '#ffd45a',
  sad: '#2f5bc4',
  angry: '#d9412f',
  surprised: '#20b2aa',
  focused: '#1e5a46',
};

/**
 * The mood of a face from MediaPipe's blendshapes (52 scores from 0 to 1). A score per mood with
 * weights that make up for the different ranges (a smile easily reaches 0.7, a frown rarely
 * passes 0.3); neutral wins below 0.22.
 */
export function moodFromFace(scores: Readonly<Record<string, number>>): Mood {
  const get = (name: string) => scores[name] ?? 0;
  const both = (name: string) => (get(`${name}Left`) + get(`${name}Right`)) / 2;
  const smile = both('mouthSmile');
  const frown = both('mouthFrown');
  const browDown = both('browDown');
  const browInnerUp = get('browInnerUp');
  const browOuterUp = both('browOuterUp');
  const eyeWide = both('eyeWide');
  const eyeSquint = both('eyeSquint');
  const jawOpen = get('jawOpen');
  const cheekSquint = both('cheekSquint');
  const noseSneer = both('noseSneer');
  const mouthPress = both('mouthPress');
  // Brows drawn down and in (not up in the middle): the clearest sign of anger.
  const furrow = Math.max(0, browDown - browInnerUp * 0.6);

  const result: Record<Mood, number> = {
    neutral: 0.22,
    happy: smile + cheekSquint * 0.35 - browDown * 0.3,
    surprised:
      jawOpen * 0.7 +
      (browInnerUp + browOuterUp) * 0.45 +
      eyeWide * 0.9 -
      smile * 0.4 -
      browDown * 0.6,
    angry:
      furrow * 1.9 + browDown * 0.5 + noseSneer * 1.1 + mouthPress * 0.9 + eyeSquint * 0.3 - smile,
    sad:
      frown * 2.6 +
      browInnerUp * 0.9 +
      both('mouthLowerDown') * 0.5 -
      smile -
      jawOpen * 0.4 -
      eyeWide * 0.8,
    focused: eyeSquint * 0.9 - furrow * 1.2 - jawOpen * 0.5 - smile * 0.4 - frown * 0.8,
  };
  let best: Mood = 'neutral';
  for (const mood of moods) if (result[mood] > result[best]) best = mood;
  return best;
}

/** The mood seen most often in the last frames (so one odd frame does not change it). */
export function steadyMood(recent: readonly Mood[]): Mood {
  const counts = new Map<Mood, number>();
  let best: Mood = 'neutral';
  for (const mood of recent) {
    const count = (counts.get(mood) ?? 0) + 1;
    counts.set(mood, count);
    if (count > (counts.get(best) ?? 0)) best = mood;
  }
  return best;
}

export const gestures = ['none', 'open', 'fist', 'peace', 'point', 'other'] as const;
export type Gesture = (typeof gestures)[number];

/**
 * The gesture of a hand from its 21 landmarks (0 the wrist, 8 the tip of the index finger…): a
 * finger is up when its tip is above its middle joint.
 */
export function gestureOf(landmarks: readonly Point[]): Gesture {
  if (landmarks.length < 21) return 'none';
  const up = (tip: number, joint: number) => landmarks[tip]!.y < landmarks[joint]!.y;
  const index = up(8, 6);
  const middle = up(12, 10);
  const ring = up(16, 14);
  const pinky = up(20, 18);
  if (index && middle && ring && pinky) return 'open';
  if (!index && !middle && !ring && !pinky) return 'fist';
  if (index && middle && !ring && !pinky) return 'peace';
  if (index && !middle && !ring && !pinky) return 'point';
  return 'other';
}

/**
 * Where the tip of the index finger points on a painting: the camera sees a mirror image, so
 * left and right are turned back; a margin of the camera's picture reaches the painting's edges.
 */
export function fingerPoint(
  landmarks: readonly Point[],
  size: { width: number; height: number },
  margin = 0.1,
): Point | null {
  const tip = landmarks[8];
  if (!tip) return null;
  const stretch = (value: number) => Math.min(1, Math.max(0, (value - margin) / (1 - margin * 2)));
  return { x: stretch(1 - tip.x) * size.width, y: stretch(tip.y) * size.height };
}

/** One step of smoothing: `amount` 0 follows at once, near 1 follows slowly (steadier lines). */
export function smoothPoint(previous: Point | null, next: Point, amount: number): Point {
  if (!previous) return next;
  const keep = Math.min(0.95, Math.max(0, amount));
  return {
    x: previous.x + (next.x - previous.x) * (1 - keep),
    y: previous.y + (next.y - previous.y) * (1 - keep),
  };
}

export interface SoundLevels {
  bass: number;
  mid: number;
  treble: number;
  /** The average of the three, 0–1. */
  total: number;
}

export const silence: SoundLevels = { bass: 0, mid: 0, treble: 0, total: 0 };

/**
 * Loudness from an analyser's frequency bytes (256 bins of 0–255 for an FFT of 512): low,
 * middle and high bands, each 0–1.
 */
export function soundLevels(bins: ArrayLike<number>): SoundLevels {
  const average = (from: number, to: number) => {
    let sum = 0;
    const end = Math.min(to, bins.length);
    for (let index = from; index < end; index += 1) sum += bins[index]!;
    return end > from ? sum / (end - from) / 255 : 0;
  };
  const bass = average(0, 15);
  const mid = average(15, 80);
  const treble = average(80, 256);
  return { bass, mid, treble, total: (bass + mid + treble) / 3 };
}

/**
 * A voice paints while it is heard: louder is thicker and stronger. Below `quiet` nothing is
 * painted; a burst needs a loud sound and then a pause before the next (`armed`).
 */
export const voiceQuiet = 0.06;
export const voiceLoud = 0.18;
export const voiceRearm = 0.08;

export function voiceStroke(level: number, size: number): { width: number; alpha: number } | null {
  if (level <= voiceQuiet) return null;
  return {
    width: Math.max(2, size * (0.4 + level * 2.2)),
    alpha: Math.min(1, (70 + level * 420) / 255),
  };
}

export function voiceBurst(level: number, armed: boolean): { burst: boolean; armed: boolean } {
  if (armed && level > voiceLoud) return { burst: true, armed: false };
  if (!armed && level < voiceRearm) return { burst: false, armed: true };
  return { burst: false, armed };
}
