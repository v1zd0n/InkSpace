/**
 * How high or low a voice is, from the microphone's sound, and the brush size it gives: a deep
 * voice paints thick, a high one thin. Only the pitch counts, not how loud the voice is.
 */

/** The voices people speak and sing with, in hertz: lower and higher sounds are not a voice. */
export const lowestVoice = 70;
export const highestVoice = 700;

/** Below this loudness (root mean square, 0–1) the sound is taken for silence. */
const quietLevel = 0.01;

/**
 * The pitch of a short piece of sound (−1…1 samples), in hertz, or null when no voice is heard
 * (silence, noise, or a sound outside a voice's range). It finds the delay at which the sound
 * repeats itself best (autocorrelation), and refines it between two samples.
 */
export function pitchOf(samples: ArrayLike<number>, sampleRate: number): number | null {
  const size = samples.length;
  let power = 0;
  for (let index = 0; index < size; index += 1) power += samples[index]! ** 2;
  if (Math.sqrt(power / size) < quietLevel) return null;

  const shortest = Math.max(2, Math.floor(sampleRate / highestVoice));
  const longest = Math.min(size - 1, Math.ceil(sampleRate / lowestVoice));
  if (longest <= shortest) return null;

  // How alike the sound is to itself `lag` samples later, from 1 (the same) to −1.
  const likeness = (lag: number) => {
    let sum = 0;
    let first = 0;
    let second = 0;
    for (let index = 0; index + lag < size; index += 1) {
      const a = samples[index]!;
      const b = samples[index + lag]!;
      sum += a * b;
      first += a * a;
      second += b * b;
    }
    return first > 0 && second > 0 ? sum / Math.sqrt(first * second) : 0;
  };

  const scores: number[] = [];
  let best = 0;
  for (let lag = shortest; lag <= longest; lag += 1) {
    scores[lag] = likeness(lag);
    if (scores[lag]! > best) best = scores[lag]!;
  }
  // A voice repeats itself clearly; noise does not.
  if (best < 0.8) return null;
  // The first peak near the best one: the period itself, not twice or three times it.
  let lag = shortest;
  while (lag <= longest && scores[lag]! < best * 0.95) lag += 1;
  while (lag < longest && scores[lag + 1]! > scores[lag]!) lag += 1;
  // A parabola through the peak and its neighbours, for a pitch between two whole delays.
  const before = scores[lag - 1] ?? scores[lag]!;
  const after = scores[lag + 1] ?? scores[lag]!;
  const bend = before - 2 * scores[lag]! + after;
  const shift = bend === 0 ? 0 : (0.5 * (before - after)) / bend;
  const hertz = sampleRate / (lag + shift);
  return hertz >= lowestVoice && hertz <= highestVoice ? hertz : null;
}

/** The voices the brush sizes are spread over: a deep man's voice to a high child's voice. */
export const deepVoice = 90;
export const highVoice = 450;

/**
 * The brush size for a pitch, between `smallest` and `biggest`: a deep voice gives the biggest,
 * a high one the smallest. The scale follows the ear (an octave is always the same step).
 */
export function sizeFromPitch(hertz: number, smallest: number, biggest: number): number {
  const low = Math.log2(deepVoice);
  const high = Math.log2(highVoice);
  const share = (Math.log2(Math.min(highVoice, Math.max(deepVoice, hertz))) - low) / (high - low);
  return Math.round(biggest - share * (biggest - smallest));
}

/**
 * A steadier pitch: each new reading moves the kept one a part of the way (a voice wavers a
 * little all the time), and a gap of silence keeps it.
 */
export function steadyPitch(kept: number | null, heard: number | null, follow = 0.35) {
  if (heard === null) return kept;
  if (kept === null) return heard;
  return kept + (heard - kept) * follow;
}
