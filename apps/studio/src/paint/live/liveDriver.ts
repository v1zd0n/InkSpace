import {
  burstOps,
  fingerPoint,
  type Gesture,
  type Mood,
  moodColors,
  type PaintAction,
  type PaintOp,
  type Point,
  rgba,
  smoothPoint,
  Swarm,
  voiceBurst,
  voiceStroke,
  voiceTint,
} from '@ssb/paint';

import type { LiveOverlay, PaintOptions } from '../PaintEngine';
import type { LiveReading } from './liveSource';

/** The parts of the painting engine the live tools use (a fake one in tests). */
export interface LiveCanvas {
  width: number;
  height: number;
  options: PaintOptions;
  pointer: { point: Point | null; down: boolean };
  cursor: Point | null;
  penDown: boolean;
  setOverlay(overlay: LiveOverlay): void;
  paintLive(ops: PaintOp[]): void;
  brushLive(from: Point, to: Point): void;
  commitLive(action: PaintAction): void;
}

export const voiceModes = ['paint', 'burst'] as const;
export type VoiceMode = (typeof voiceModes)[number];

export interface LiveSettings {
  /** The hand's pen is lifted (by the button or a voice command). */
  handPaused: boolean;
  /** Steadier hand lines (0 follows at once, 0.6 smooths the shaking). */
  smoothing: number;
  voiceMode: VoiceMode;
}

/** What a frame found, for the words and pictures beside the painting. */
export interface LiveReport {
  handVisible: boolean;
  gesture: Gesture;
  mood: Mood;
  /** A live tool is painting right now. */
  painting: boolean;
}

/** The particles of the brush. */
const swarmSize = 48;

/**
 * Turns what the camera and the microphone read into paint, frame by frame:
 * - the particle brush gathers around the pressed pointer, the keyboard cursor with its pen down,
 *   or the hand (an open hand lifts the pen) and leaves dots as it moves, coloured by the mood;
 * - the hand draws with the chosen brush where the index finger points; an open hand lifts the
 *   pen, closing it goes on from the new place;
 * - the voice paints while it is heard, where the hand, the pointer or the cursor is: louder is
 *   thicker and the tone shifts the colour; or a loud sound bursts paint.
 * Each stroke, swarm or burst becomes one step of the history.
 */
export class LiveDriver {
  private swarm: Swarm | null = null;
  private swarmPainted = false;
  private handPoint: Point | null = null;
  private handDrawing = false;
  private voiceLast: Point | null = null;
  private voiceDrew = false;
  private armed = true;

  constructor(private random: () => number = Math.random) {}

  /** The colour a live tool paints with: the mood's, when the camera sees one and it is wanted. */
  static colour(options: PaintOptions, mood: Mood, followMood: boolean): string {
    return followMood && mood !== 'neutral' ? moodColors[mood] : options.paint.color;
  }

  /** Ends whatever was being painted (the tool changed, the camera went off), keeping it. */
  finish(canvas: LiveCanvas): void {
    this.endSwarm(canvas);
    this.endHand(canvas);
    this.endVoice(canvas);
    canvas.setOverlay({});
  }

  frame(
    canvas: LiveCanvas,
    reading: LiveReading,
    settings: LiveSettings,
    followMood: boolean,
  ): LiveReport {
    const { tool } = canvas.options;
    const size = { width: canvas.width, height: canvas.height };
    const finger = reading.hand ? fingerPoint(reading.hand, size) : null;
    const handPoint = finger
      ? (this.handPoint = smoothPoint(this.handPoint, finger, settings.smoothing))
      : null;
    if (!finger) this.handPoint = null;
    const report: LiveReport = {
      handVisible: finger !== null,
      gesture: reading.gesture,
      mood: reading.mood,
      painting: false,
    };
    const colour = LiveDriver.colour(canvas.options, reading.mood, followMood);

    if (tool !== 'particles') this.endSwarm(canvas);
    if (tool !== 'hand') this.endHand(canvas);
    if (tool !== 'voice') this.endVoice(canvas);

    if (tool === 'particles') report.painting = this.particles(canvas, reading, handPoint, colour);
    else if (tool === 'hand') report.painting = this.hand(canvas, reading, handPoint, settings);
    else if (tool === 'voice')
      report.painting = this.voice(canvas, reading, handPoint, settings, colour);
    return report;
  }

  private particles(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    colour: string,
  ): boolean {
    const { pointer, cursor, penDown, options } = canvas;
    const steering = hand ?? (pointer.down ? pointer.point : null) ?? (penDown ? cursor : null);
    const painting = hand ? reading.gesture !== 'open' : steering !== null;
    if (!steering) {
      this.endSwarm(canvas);
      canvas.setOverlay({});
      return false;
    }
    this.swarm ??= new Swarm(swarmSize, steering, this.random);
    const input = {
      anchor: steering,
      mood: reading.mood,
      gesture: hand ? reading.gesture : 'none',
      sound: reading.sound,
      color: colour,
      size: options.paint.size,
    } as const;
    this.swarm.step(input, canvas);
    if (painting) {
      canvas.paintLive(this.swarm.dots(input, options.paint.opacity));
      this.swarmPainted = true;
    } else {
      this.endSwarm(canvas, false);
    }
    canvas.setOverlay({ particles: this.swarm.particles });
    return painting;
  }

  private endSwarm(canvas: LiveCanvas, forget = true): void {
    if (this.swarmPainted) {
      canvas.commitLive({ tool: 'particles', color: canvas.options.paint.color });
      this.swarmPainted = false;
    }
    if (forget) this.swarm = null;
  }

  private hand(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    settings: LiveSettings,
  ): boolean {
    if (!hand) {
      this.endHand(canvas);
      canvas.setOverlay({});
      return false;
    }
    const down = reading.gesture !== 'open' && !settings.handPaused;
    if (down && this.handDrawing && this.lastHand) canvas.brushLive(this.lastHand, hand);
    else if (down) canvas.brushLive(hand, hand);
    else this.endHand(canvas);
    this.handDrawing = down;
    this.lastHand = down ? hand : null;
    canvas.setOverlay({ ring: { point: hand, active: down, size: canvas.options.paint.size / 2 } });
    return down;
  }

  private lastHand: Point | null = null;

  private endHand(canvas: LiveCanvas): void {
    if (this.handDrawing) {
      const { brush, paint } = canvas.options;
      canvas.commitLive({ tool: 'brush', style: brush, color: paint.color });
    }
    this.handDrawing = false;
    this.lastHand = null;
  }

  private voice(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    settings: LiveSettings,
    colour: string,
  ): boolean {
    const at = hand ?? canvas.pointer.point ?? canvas.cursor;
    const level = reading.sound.total;
    if (!at) {
      this.endVoice(canvas);
      canvas.setOverlay({});
      return false;
    }
    const { paint } = canvas.options;
    canvas.setOverlay({ ring: { point: at, active: level > 0.06, size: 10 + level * 140 } });
    if (settings.voiceMode === 'burst') {
      const next = voiceBurst(level, this.armed);
      this.armed = next.armed;
      if (next.burst) {
        canvas.paintLive(
          burstOps(
            at,
            { ...paint, color: colour, size: Math.max(paint.size, 8) * (1 + level * 2) },
            this.random,
          ),
        );
        canvas.commitLive({ tool: 'burst', color: colour });
      }
      return next.burst;
    }
    const stroke = voiceStroke(level, paint.size);
    if (!stroke) {
      this.endVoice(canvas);
      return false;
    }
    const tint = voiceTint(colour, { bass: reading.sound.bass, treble: reading.sound.treble });
    canvas.paintLive([
      {
        kind: 'stroke',
        points: [this.voiceLast ?? at, at],
        width: stroke.width,
        color: rgba(tint, stroke.alpha * paint.opacity),
        cap: 'round',
      },
    ]);
    this.voiceLast = at;
    this.voiceDrew = true;
    return true;
  }

  private endVoice(canvas: LiveCanvas): void {
    if (this.voiceDrew)
      canvas.commitLive({ tool: 'brush', style: 'brush', color: canvas.options.paint.color });
    this.voiceDrew = false;
    this.voiceLast = null;
  }
}
