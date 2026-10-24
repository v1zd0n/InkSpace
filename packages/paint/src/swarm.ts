import { hexToRgb, rgba } from './color.js';
import type { Gesture, Mood, SoundLevels } from './live.js';
import type { PaintOp, Point, Random, Rgb } from './types.js';

/** How a mood moves the swarm and what its particles look like. */
export const moodMotion: Record<
  Mood,
  { motion: 'wander' | 'wave' | 'fall' | 'chaotic' | 'explode' | 'orbit'; size: number }
> = {
  neutral: { motion: 'wander', size: 1 },
  happy: { motion: 'wave', size: 1.5 },
  sad: { motion: 'fall', size: 0.6 },
  angry: { motion: 'chaotic', size: 1.2 },
  surprised: { motion: 'explode', size: 1.3 },
  focused: { motion: 'orbit', size: 0.9 },
};

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it is drawn to. */
  tx: number;
  ty: number;
  color: Rgb;
  age: number;
}

export interface SwarmInput {
  /** Where the swarm gathers: the pointer, the keyboard cursor or the hand. */
  anchor: Point;
  mood: Mood;
  gesture: Gesture;
  sound: SoundLevels;
  /** The colour of the particles (the mood's, or the chosen one). */
  color: string;
  /** The tool size: how big the particles are. */
  size: number;
}

/**
 * The particle brush (after the Chorus brush): a swarm that gathers around a point and moves as
 * the mood says – waves when happy, falls when sad, darts about when angry, bursts apart when
 * surprised, circles when focused. The hand's gesture shapes it: an open hand scatters it, a fist
 * draws it tight, a peace sign splits it in two, a pointing finger lines it up. A voice makes it
 * restless and bigger. While it paints, every particle leaves a dot where it is.
 */
export class Swarm {
  particles: Particle[];

  constructor(
    count: number,
    center: Point,
    private random: Random,
  ) {
    this.particles = Array.from({ length: count }, () => ({
      x: center.x + (random() - 0.5) * 80,
      y: center.y + (random() - 0.5) * 80,
      vx: 0,
      vy: 0,
      tx: center.x,
      ty: center.y,
      color: { r: 42, g: 37, b: 34 },
      age: 0,
    }));
  }

  /** The middle of the swarm. */
  centre(): Point {
    const count = this.particles.length || 1;
    return {
      x: this.particles.reduce((sum, particle) => sum + particle.x, 0) / count,
      y: this.particles.reduce((sum, particle) => sum + particle.y, 0) / count,
    };
  }

  /** Where each particle is drawn to, from the anchor and the gesture. */
  private aim({ anchor, gesture, size }: SwarmInput): void {
    const spread = Math.max(30, size * 5);
    this.particles.forEach((particle, index) => {
      const r = this.random;
      switch (gesture) {
        case 'open':
          particle.tx = anchor.x + (r() - 0.5) * spread * 3;
          particle.ty = anchor.y + (r() - 0.5) * spread * 3;
          break;
        case 'fist':
          particle.tx = anchor.x + (r() - 0.5) * spread * 0.3;
          particle.ty = anchor.y + (r() - 0.5) * spread * 0.3;
          break;
        case 'peace':
          particle.tx =
            anchor.x + (index % 2 === 0 ? -spread * 2 : spread * 2) + (r() - 0.5) * spread * 0.5;
          particle.ty = anchor.y + (r() - 0.5) * spread * 0.5;
          break;
        case 'point':
          particle.tx = anchor.x + (index - this.particles.length / 2) * (spread / 10);
          particle.ty = anchor.y;
          break;
        default:
          particle.tx = anchor.x + (r() - 0.5) * spread * 1.6;
          particle.ty = anchor.y + (r() - 0.5) * spread * 1.6;
      }
    });
  }

  /** One frame (about 1/60 s): the particles move towards their aim, as the mood moves them. */
  step(input: SwarmInput, bounds: { width: number; height: number }): void {
    this.aim(input);
    const { motion } = moodMotion[input.mood];
    const centre = this.centre();
    const target = hexToRgb(input.color);
    const r = this.random;
    for (const particle of this.particles) {
      particle.age += 1;
      const pull = input.gesture === 'fist' ? 0.15 : 0.06;
      particle.vx += (particle.tx - particle.x) * pull + (r() - 0.5) * 0.4;
      particle.vy += (particle.ty - particle.y) * pull + (r() - 0.5) * 0.4;
      const dx = particle.x - centre.x;
      const dy = particle.y - centre.y;
      const away = Math.hypot(dx, dy) || 1;
      switch (motion) {
        case 'wave':
          particle.vx += Math.sin(particle.age * 0.05 + particle.tx) * 0.3;
          particle.vy += Math.cos(particle.age * 0.04 + particle.ty) * 0.2;
          break;
        case 'fall':
          particle.vy += 0.6;
          break;
        case 'chaotic':
          particle.vx += (r() - 0.5) * 3;
          particle.vy += (r() - 0.5) * 3;
          break;
        case 'explode':
          particle.vx += (dx / away) * 0.8;
          particle.vy += (dy / away) * 0.8;
          break;
        case 'orbit':
          particle.vx += -dy * 0.01;
          particle.vy += dx * 0.01;
          break;
        default:
          break;
      }
      particle.vx += (r() - 0.5) * input.sound.mid * 6;
      particle.vy += (r() - 0.5) * input.sound.mid * 6;
      particle.vx *= 0.85;
      particle.vy *= 0.85;
      particle.x = Math.min(bounds.width, Math.max(0, particle.x + particle.vx));
      particle.y = Math.min(bounds.height, Math.max(0, particle.y + particle.vy));
      particle.color = {
        r: particle.color.r + (target.r - particle.color.r) * 0.12,
        g: particle.color.g + (target.g - particle.color.g) * 0.12,
        b: particle.color.b + (target.b - particle.color.b) * 0.12,
      };
    }
  }

  /** The dot each particle leaves on the painting in this frame. */
  dots(input: SwarmInput, opacity: number): PaintOp[] {
    const radius = Math.max(
      1,
      (input.size / 4) * moodMotion[input.mood].size * (1 + input.sound.bass * 2),
    );
    return this.particles.map((particle) => ({
      kind: 'dot' as const,
      x: particle.x,
      y: particle.y,
      radius,
      color: rgba(particle.color, opacity * 0.55),
    }));
  }
}
