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

/** A point of a hand from the camera: 0–1 of the picture, `z` its depth when it is known. */
export interface HandPoint extends Point {
  z?: number;
}

const between = (a: HandPoint, b: HandPoint) =>
  Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/**
 * The gesture of a hand from its 21 landmarks (0 the wrist, 8 the tip of the index finger…): a
 * finger is stretched when its tip is further from the wrist than its middle joint. That holds
 * however the hand is turned (up, sideways, tilted), unlike "the tip is above the joint".
 */
export function gestureOf(landmarks: readonly HandPoint[]): Gesture {
  if (landmarks.length < 21) return 'none';
  const wrist = landmarks[0]!;
  const up = (tip: number, joint: number) =>
    between(wrist, landmarks[tip]!) > between(wrist, landmarks[joint]!) * 1.05;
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

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The size of a hand: the length of the palm (wrist 0 to the knuckle of the middle finger 9), or
 * its width (knuckles 5 to 17) when the hand is tilted so that the length looks short; in depth
 * too when the camera gives it. Null without a hand.
 */
export function palmSize(landmarks: readonly HandPoint[]): number | null {
  if (landmarks.length < 21) return null;
  const size = Math.max(
    between(landmarks[0]!, landmarks[9]!),
    between(landmarks[5]!, landmarks[17]!) * 1.25,
  );
  return size > 0 ? size : null;
}

/**
 * How far apart the tips of the thumb (4) and the index finger (8) are, measured in the size of
 * the hand, so it is the same near the camera and far from it, and with the hand turned. Null
 * without a hand.
 */
export function pinchRatio(landmarks: readonly HandPoint[]): number | null {
  const size = palmSize(landmarks);
  if (size === null) return null;
  return between(landmarks[4]!, landmarks[8]!) / size;
}

/** Fingers closer than this (in hand sizes) put the pen down… */
export const pinchClose = 0.32;
/** …and only further apart than this lift it again, so the line does not break at the edge. */
export const pinchOpen = 0.5;

/** The two edges of a pinch: closer than `close` puts the pen down, further than `open` lifts it. */
export interface PinchThresholds {
  close: number;
  open: number;
}

export const defaultPinch: PinchThresholds = { close: pinchClose, open: pinchOpen };

/** Whether the pen is down for a pinch, given whether it was. */
export function pinchDown(
  wasDown: boolean,
  ratio: number | null,
  thresholds: PinchThresholds = defaultPinch,
): boolean {
  if (ratio === null) return false;
  return wasDown ? ratio < thresholds.open : ratio < thresholds.close;
}

/**
 * The edges of the pinch for one person's hand, from the pinch measured with the fingers apart
 * and pinched (calibration): the pen goes down a third of the way from pinched to apart and lifts
 * at half of it. Null when the two are too close together to tell apart.
 */
export function pinchThresholdsFrom(apart: number, pinched: number): PinchThresholds | null {
  if (!(apart > 0) || !(pinched >= 0) || apart - pinched < 0.15) return null;
  const span = apart - pinched;
  return { close: pinched + span * 0.33, open: pinched + span * 0.5 };
}

/**
 * Two fingers held up in a clear V – the sign that opens the wheel of colours: the index and the
 * middle finger stretched and apart, the ring and the little finger bent, and the thumb away from
 * the index finger. A pinch with the middle finger loosely up is not one, so painting with a
 * pinch never opens the wheel.
 */
export function vSign(landmarks: readonly HandPoint[]): boolean {
  if (gestureOf(landmarks) !== 'peace') return false;
  const size = palmSize(landmarks);
  if (size === null) return false;
  const spread = between(landmarks[8]!, landmarks[12]!) / size;
  const thumb = between(landmarks[4]!, landmarks[8]!) / size;
  return spread > 0.3 && thumb > 0.6;
}

/** What would help the camera see the hand better. */
export type HandHint = 'far' | 'near' | 'edge';

/**
 * Whether the hand is too far from the camera (small), too near (big), or at the edge of the
 * picture (where it is lost); null when it is well placed.
 */
export function handHint(landmarks: readonly HandPoint[]): HandHint | null {
  const size = palmSize(landmarks);
  if (size === null) return null;
  if (size < 0.07) return 'far';
  if (size > 0.4) return 'near';
  const out = (value: number) => value < 0.03 || value > 0.97;
  if ([0, 4, 8, 12, 20].some((index) => out(landmarks[index]!.x) || out(landmarks[index]!.y))) {
    return 'edge';
  }
  return null;
}

/**
 * Where a pinch points on a painting: between the tips of the thumb and the index finger, turned
 * back from the camera's mirror image. Only the middle of the camera's picture (without `margin`
 * on each side) reaches the painting's edges, so the hand need not go to the edge of the picture.
 */
export function pinchPoint(
  landmarks: readonly Point[],
  size: { width: number; height: number },
  margin = 0.15,
): Point | null {
  const thumb = landmarks[4];
  const index = landmarks[8];
  if (!thumb || !index) return null;
  const stretch = (value: number) => Math.min(1, Math.max(0, (value - margin) / (1 - margin * 2)));
  return {
    x: stretch(1 - (thumb.x + index.x) / 2) * size.width,
    y: stretch((thumb.y + index.y) / 2) * size.height,
  };
}

/**
 * The One Euro filter (Casiez, Roussel and Vogel, 2012) for a moving point: strong smoothing while
 * the hand moves slowly (no shaking), little while it moves fast (no lag). `minCutoff` (Hz) sets
 * the smoothing at rest, `beta` how quickly speed lowers it.
 */
export class OneEuroFilter {
  private last: { point: Point; speed: Point; time: number } | null = null;

  constructor(
    private minCutoff = 1.5,
    private beta = 0.02,
    private derivativeCutoff = 1,
  ) {}

  /** New settings, keeping the point it is at. */
  tune(minCutoff: number, beta = this.beta): void {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  reset(): void {
    this.last = null;
  }

  filter(point: Point, time: number): Point {
    const last = this.last;
    if (!last || time <= last.time) {
      this.last = { point, speed: { x: 0, y: 0 }, time };
      return point;
    }
    const seconds = (time - last.time) / 1000;
    const weight = (cutoff: number) => {
      const tau = 1 / (2 * Math.PI * cutoff);
      return 1 / (1 + tau / seconds);
    };
    const raw = { x: (point.x - last.point.x) / seconds, y: (point.y - last.point.y) / seconds };
    const d = weight(this.derivativeCutoff);
    const speed = {
      x: last.speed.x + d * (raw.x - last.speed.x),
      y: last.speed.y + d * (raw.y - last.speed.y),
    };
    const a = weight(this.minCutoff + this.beta * Math.hypot(speed.x, speed.y));
    const next = {
      x: last.point.x + a * (point.x - last.point.x),
      y: last.point.y + a * (point.y - last.point.y),
    };
    this.last = { point: next, speed, time };
    return next;
  }

  /**
   * Where the point will be `ms` milliseconds on at its speed, so a fast hand is followed with less
   * delay: only while it moves fast (a slow hand stays steady), and never more than `most` pixels.
   */
  predict(ms: number, { fast = 250, most = 24 } = {}): Point | null {
    const last = this.last;
    if (!last) return null;
    const speed = Math.hypot(last.speed.x, last.speed.y);
    if (speed < fast || ms <= 0) return last.point;
    const reach = Math.min(most, (speed * ms) / 1000);
    return {
      x: last.point.x + (last.speed.x / speed) * reach,
      y: last.point.y + (last.speed.y / speed) * reach,
    };
  }
}

/**
 * Points along the curve from `from` to `to` bent towards `control` (a quadratic Bézier): drawing
 * from the middle of one step to the middle of the next through the point between them turns the
 * corners of a few points a second into a round line.
 */
export function curvePoints(from: Point, control: Point, to: Point, step = 4): Point[] {
  const length = distance(from, control) + distance(control, to);
  const count = Math.max(1, Math.ceil(length / step));
  const points: Point[] = [];
  for (let index = 1; index <= count; index += 1) {
    const t = index / count;
    const u = 1 - t;
    points.push({
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    });
  }
  return points;
}
