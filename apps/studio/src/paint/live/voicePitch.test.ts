import { describe, expect, it } from 'vitest';

import { pitchOf, sizeFromPitch, steadyPitch } from './voicePitch';

const rate = 48_000;

/** A voice-like sound of `hertz`: the note with two weaker overtones, `count` samples long. */
function voice(hertz: number, count = 2048, loudness = 0.4): Float32Array {
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const phase = (2 * Math.PI * hertz * index) / rate;
    samples[index] =
      loudness * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase));
  }
  return samples;
}

describe('pitchOf', () => {
  it('hears how high a voice is, deep or high', () => {
    for (const hertz of [95, 140, 220, 330, 520]) {
      expect(pitchOf(voice(hertz), rate)).toBeCloseTo(hertz, -0.5);
    }
  });

  it('hears no voice in silence, noise or a sound far outside a voice', () => {
    expect(pitchOf(new Float32Array(2048), rate)).toBeNull();
    expect(pitchOf(voice(200, 2048, 0.001), rate)).toBeNull();
    let seed = 7;
    const noise = Float32Array.from({ length: 2048 }, () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647 - 0.5) * 0.8;
    });
    expect(pitchOf(noise, rate)).toBeNull();
    // A low hum (a fridge, the mains) is no voice.
    expect(pitchOf(voice(30), rate)).toBeNull();
  });
});

describe('sizeFromPitch', () => {
  it('gives a deep voice the thickest brush and a high one the thinnest', () => {
    expect(sizeFromPitch(90, 4, 60)).toBe(60);
    expect(sizeFromPitch(60, 4, 60)).toBe(60);
    expect(sizeFromPitch(450, 4, 60)).toBe(4);
    expect(sizeFromPitch(900, 4, 60)).toBe(4);
    const middle = sizeFromPitch(Math.sqrt(90 * 450), 4, 60);
    expect(middle).toBe(32);
    expect(sizeFromPitch(150, 4, 60)).toBeGreaterThan(sizeFromPitch(250, 4, 60));
  });
});

describe('steadyPitch', () => {
  it('moves part of the way to what is heard, and keeps the pitch through silence', () => {
    expect(steadyPitch(null, 200)).toBe(200);
    expect(steadyPitch(200, 300, 0.5)).toBe(250);
    expect(steadyPitch(200, null)).toBe(200);
    expect(steadyPitch(null, null)).toBeNull();
  });
});
