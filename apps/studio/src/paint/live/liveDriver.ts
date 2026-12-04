import {
  burstOps,
  curvePoints,
  defaultPinch,
  type Drawing,
  fingerPoint,
  type Gesture,
  type HandHint,
  handHint,
  type Mood,
  moodColors,
  moveDrawing,
  OneEuroFilter,
  type PaintAction,
  type PaintOp,
  pinchDown,
  pinchPoint,
  pinchRatio,
  type PinchThresholds,
  type Point,
  rgba,
  Swarm,
  voiceBurst,
  voiceStroke,
  voiceTint,
  vSign,
} from '@ssb/paint';

import type { LiveOverlay, PaintOptions } from '../PaintEngine';
import {
  closedWheel,
  openingProgress,
  stepWheel,
  type WheelChoice,
  wheelChoices,
  wheelRadius,
  type WheelState,
} from './colourWheel';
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
  /** Erases between two points, from the hand (the hand's eraser). */
  eraseLive?(from: Point, to: Point): void;
  commitLive(action: PaintAction): void;
  /** The drawing under a point, which the hand takes instead of painting (none: it paints). */
  drawingAt?(point: Point): Drawing | null;
  selectDrawing?(id: string | null): void;
  /** Shows a drawing where the hand holds it, not yet a step. */
  previewDrawing?(drawing: Drawing): void;
  /** Where the hand let the drawing go becomes one step. */
  commitDrawing?(): void;
}

export const voiceModes = ['paint', 'burst'] as const;
export type VoiceMode = (typeof voiceModes)[number];

/** How the hand puts the pen down: pinching the thumb and the index finger, or any hand but an open one. */
export const handModes = ['pinch', 'point'] as const;
export type HandMode = (typeof handModes)[number];

export interface LiveSettings {
  /** The hand's pen is lifted (by the button or a voice command). */
  handPaused: boolean;
  /** Steadier hand lines: 0 follows at once, 1 smooths the shaking most. */
  smoothing: number;
  handMode: HandMode;
  /** How much of the camera's picture reaches the painting: 0 the whole, 0.3 only the middle. */
  reach: number;
  voiceMode: VoiceMode;
  /** The edges of the pinch measured for this person's hand (null: the usual ones). */
  pinch?: PinchThresholds | null;
  /** The colours of the hand's wheel (the site's, then the desk's). */
  wheelColours?: readonly string[];
  /** The hand erases instead of painting ("Гума"). */
  handErase?: boolean;
  /**
   * The hand sets the brush's size instead of painting: the gap between the thumb and the index
   * finger is the size, until the other hand shows an open palm (a "stop") and keeps it.
   */
  sizing?: boolean;
  /** The colour of each mood, when the colour follows it (the person's own, or the usual ones). */
  moodColours?: Readonly<Record<Exclude<Mood, 'neutral'>, string>>;
}

/** The brush sizes the gap between the thumb and the index finger spreads over. */
export const pinchSizes = { smallest: 2, biggest: 60 } as const;
/** The gaps (in hand sizes) of the smallest and the biggest brush. */
const pinchGaps = { closed: 0.15, open: 1.1 } as const;
/** Milliseconds the other hand's open palm is held to say "stop" while the size is set. */
export const stopHold = 400;

/** The brush size for a gap between the thumb and the index finger (in hand sizes). */
export function sizeFromPinch(gap: number): number {
  const share = (gap - pinchGaps.closed) / (pinchGaps.open - pinchGaps.closed);
  const clamped = Math.min(1, Math.max(0, share));
  return Math.round(pinchSizes.smallest + clamped * (pinchSizes.biggest - pinchSizes.smallest));
}

/** The colours of the desk, on the wheel when the site gives none. */
export const deskColours = [
  '#2a2522',
  '#ffffff',
  '#ff5a5a',
  '#ff8b5a',
  '#ffd45a',
  '#1e5a46',
  '#2f5bc4',
  '#8a6a4a',
] as const;

/** Milliseconds the camera may lose the hand without the line breaking. */
export const handGrace = 200;
/** Milliseconds the ring looks ahead of a fast hand. */
const lookAhead = 20;

/** The One Euro filter's rest cutoff for a smoothing of 0–1: lower is steadier. */
export const cutoffFor = (smoothing: number) => 4 - Math.min(1, Math.max(0, smoothing)) * 3.4;

/** What a frame found, for the words and pictures beside the painting. */
export interface LiveReport {
  handVisible: boolean;
  gesture: Gesture;
  mood: Mood;
  /** A live tool is painting right now. */
  painting: boolean;
  /** How far the thumb and the index finger are apart, in hand sizes (null without a hand). */
  pinch: number | null;
  /** The name of the drawing the hand holds (null: none). */
  holding: string | null;
  /** What would help the camera see the hand (null: it sees it well). */
  hint: HandHint | null;
  /** The hand's wheel of colours. */
  wheel: WheelState['phase'];
  /** What the hand chose on the wheel this frame. */
  chosen?: WheelChoice;
  /** The brush size the fingers set this frame (while the size is being set). */
  size?: number;
  /** The other hand said "stop": the size set before it is kept. */
  sizingDone?: boolean;
  /** A second hand is in view (to say "stop" with, while the size is set). */
  otherHand?: boolean;
}

/** The particles of the brush. */
const swarmSize = 48;

/**
 * Turns what the camera and the microphone read into paint, frame by frame:
 * - the particle brush gathers around the pressed pointer, the keyboard cursor with its pen down,
 *   or the hand (an open hand lifts the pen) and leaves dots as it moves, coloured by the mood;
 * - the hand draws with the chosen brush where the index finger points; an open hand lifts the
 *   pen, closing it goes on from the new place; putting the pen down on a drawing takes the
 *   drawing instead, which follows the hand until it opens again (one step);
 * - the voice paints while it is heard, where the hand, the pointer or the cursor is: louder is
 *   thicker and the tone shifts the colour; or a loud sound bursts paint.
 * Each stroke, swarm or burst becomes one step of the history.
 */
export class LiveDriver {
  private swarm: Swarm | null = null;
  private swarmPainted = false;
  private readonly filter = new OneEuroFilter();
  private handDrawing = false;
  /** Whether the hand's pen is down (with the pinch's two thresholds, or two equal frames). */
  private handDown = false;
  private votes = 0;
  /** The middle of the last drawn step, where the next round piece of line starts. */
  private lastMiddle: Point | null = null;
  private voiceLast: Point | null = null;
  private voiceDrew = false;
  private armed = true;
  /** When the camera last saw the hand, and where it pointed on the painting. */
  private lastSeen = -Infinity;
  private lastPoint: Point | null = null;
  private wheel: WheelState = closedWheel;
  /** After a choice on the wheel the pinch goes on: the pen waits until the fingers part. */
  private waitForLift = false;
  /** Whether the hand's last line erased (it becomes an erasing step). */
  private erasing = false;
  /** While the size is set: the size before the other hand opened, and since when it is open. */
  private sizing = { kept: null as number | null, openSince: null as number | null };

  constructor(private random: () => number = Math.random) {}

  /** The colour a live tool paints with: the mood's, when the camera sees one and it is wanted. */
  static colour(
    options: PaintOptions,
    mood: Mood,
    followMood: boolean,
    palette: Readonly<Record<Exclude<Mood, 'neutral'>, string>> = moodColors,
  ): string {
    return followMood && mood !== 'neutral' ? palette[mood] : options.paint.color;
  }

  /** Ends whatever was being painted (the tool changed, the camera went off), keeping it. */
  finish(canvas: LiveCanvas): void {
    this.endSwarm(canvas);
    this.endHand(canvas);
    this.endVoice(canvas);
    this.wheel = closedWheel;
    this.waitForLift = false;
    canvas.setOverlay({});
  }

  /**
   * Opens the wheel of colours around the hand at once (asked by voice); false when the camera
   * sees no hand to open it around.
   */
  openWheel(time: number = performance.now()): boolean {
    if (!this.lastPoint || time - this.lastSeen > 1000) return false;
    this.wheel = { phase: 'open', since: time, centre: this.lastPoint, hovered: null };
    return true;
  }

  frame(
    canvas: LiveCanvas,
    reading: LiveReading,
    settings: LiveSettings,
    followMood: boolean,
    time: number = performance.now(),
  ): LiveReport {
    const { tool } = canvas.options;
    const size = { width: canvas.width, height: canvas.height };
    const pinch = reading.hand ? pinchRatio(reading.hand) : null;
    // A pinch points between the two fingertips (steadier than one); else the index finger.
    const raw = reading.hand
      ? settings.handMode === 'pinch'
        ? pinchPoint(reading.hand, size, settings.reach)
        : fingerPoint(reading.hand, size, settings.reach)
      : null;
    this.filter.tune(cutoffFor(settings.smoothing));
    if (!raw && tool === 'hand' && this.handDrawing && time - this.lastSeen <= handGrace) {
      // The camera lost the hand for a moment: the pen stays down and the line goes on from
      // where it was when the hand is seen again.
      return {
        handVisible: true,
        gesture: reading.gesture,
        mood: reading.mood,
        painting: true,
        pinch: null,
        holding: null,
        hint: null,
        wheel: this.wheel.phase,
      };
    }
    const handPoint = raw ? this.filter.filter(raw, time) : null;
    if (handPoint) this.lastPoint = handPoint;
    if (!raw) {
      this.filter.reset();
      this.handDown = false;
      this.votes = 0;
    } else {
      this.lastSeen = time;
      this.handDown = this.penFor(reading, pinch, settings);
    }
    const report: LiveReport = {
      handVisible: raw !== null,
      gesture: reading.gesture,
      mood: reading.mood,
      painting: false,
      pinch,
      holding: null,
      hint: reading.hand ? handHint(reading.hand) : null,
      wheel: this.wheel.phase,
    };
    const colour = LiveDriver.colour(
      canvas.options,
      reading.mood,
      followMood,
      settings.moodColours,
    );

    if (tool !== 'particles') this.endSwarm(canvas);
    if (tool !== 'hand') this.endHand(canvas);
    if (tool !== 'voice') this.endVoice(canvas);
    if (tool !== 'hand') this.wheel = closedWheel;

    if (tool === 'particles') report.painting = this.particles(canvas, reading, handPoint, colour);
    else if (tool === 'hand') {
      if (settings.sizing) {
        this.setSize(canvas, reading, handPoint, pinch, time, report);
        return report;
      }
      this.sizing = { kept: null, openSince: null };
      if (this.turnWheel(canvas, reading, handPoint, pinch, settings, time, report)) {
        report.wheel = this.wheel.phase;
        return report;
      }
      report.wheel = this.wheel.phase;
      report.painting = this.hand(canvas, reading, handPoint, settings);
      report.holding = this.holding?.drawing.name ?? null;
    } else if (tool === 'voice')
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
    const painting = hand ? this.handDown : steering !== null;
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

  /**
   * The hand's wheel of colours, before the pen: while it opens or is open the hand chooses
   * instead of painting. True while it takes the hand.
   */
  private turnWheel(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    pinch: number | null,
    settings: LiveSettings,
    time: number,
    report: LiveReport,
  ): boolean {
    if (this.holding) return false;
    const edges = settings.pinch ?? defaultPinch;
    if (this.wheel.phase === 'closed') {
      // The wheel never begins while the hand paints or is near a pinch: only a clear V of two
      // fingers, with the thumb away, opens it.
      const apart = pinch === null || pinch > edges.open;
      if (this.handDrawing || this.handDown || !apart) return false;
    } else if (this.wheel.phase === 'opening' && this.handDown) {
      // The pen came down while it was opening: painting wins.
      this.wheel = closedWheel;
      return false;
    }
    const sign = reading.hand ? vSign(reading.hand) : false;
    const choices = wheelChoices(settings.wheelColours ?? deskColours);
    const radius = wheelRadius(canvas);
    const step = stepWheel(this.wheel, {
      // Only the clear V counts as two fingers here; a loose "peace" is any other hand.
      gesture: sign ? 'peace' : reading.gesture === 'peace' ? 'other' : reading.gesture,
      point: hand,
      pinched: pinch !== null && pinch < edges.close,
      time,
      count: choices.length,
      radius,
    });
    this.wheel = step.state;
    if (step.chosen !== undefined) {
      report.chosen = choices[step.chosen];
      this.waitForLift = true;
    }
    if (this.wheel.phase === 'closed' || !this.wheel.centre) return step.chosen !== undefined;
    // Open, the wheel takes the hand (no line is being painted: it only begins with the pen up).
    if (this.wheel.phase === 'open') this.endHand(canvas);
    canvas.setOverlay({
      wheel: {
        centre: this.wheel.centre,
        radius,
        choices,
        hovered: this.wheel.hovered,
        progress: openingProgress(this.wheel, time),
      },
      ...(hand ? { ring: { point: hand, active: false, size: 8 } } : {}),
    });
    return true;
  }

  /**
   * The fingers of one hand set the brush's size: the gap between the thumb and the index finger,
   * shown as a ring of that size. The other hand's open palm, held a moment, says "stop" and keeps
   * the size set before it opened (the first hand may move a little meanwhile).
   */
  private setSize(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    pinch: number | null,
    time: number,
    report: LiveReport,
  ): void {
    this.endHand(canvas);
    if (!hand || pinch === null) {
      canvas.setOverlay({});
      return;
    }
    const kept = this.sizing;
    report.otherHand = Boolean(reading.other);
    if (reading.other?.gesture === 'open') {
      kept.openSince ??= time;
      if (time - kept.openSince >= stopHold) {
        report.sizingDone = true;
        this.sizing = { kept: null, openSince: null };
        canvas.setOverlay({});
        return;
      }
    } else {
      kept.openSince = null;
      kept.kept = sizeFromPinch(pinch);
      report.size = kept.kept;
    }
    canvas.setOverlay({
      ring: {
        point: hand,
        active: false,
        size: (kept.kept ?? canvas.options.paint.size) / 2,
        color: canvas.options.paint.color,
      },
    });
  }

  /** A piece of the hand's line: paint with the brush, or erase with the hand's eraser. */
  private stroke(canvas: LiveCanvas, from: Point, to: Point): void {
    if (this.erasing && canvas.eraseLive) canvas.eraseLive(from, to);
    else canvas.brushLive(from, to);
  }

  private hand(
    canvas: LiveCanvas,
    reading: LiveReading,
    hand: Point | null,
    settings: LiveSettings,
  ): boolean {
    // A line keeps what it began as: a new one takes the eraser as it is now.
    if (!this.handDrawing) this.erasing = Boolean(settings.handErase);
    if (!hand) {
      this.endHand(canvas);
      canvas.setOverlay({});
      return false;
    }
    if (!this.handDown) this.waitForLift = false;
    const down = this.handDown && !settings.handPaused && !this.waitForLift;
    // The pen comes down on a drawing: the hand takes it, and it follows until the hand opens.
    if (down && !this.handDrawing && !this.holding) {
      const drawing = canvas.drawingAt?.(hand) ?? null;
      if (drawing) {
        this.holding = { drawing, from: hand, moved: false };
        canvas.selectDrawing?.(drawing.id);
      }
    }
    if (this.holding) {
      if (!down) {
        this.dropDrawing(canvas);
      } else {
        const { drawing, from } = this.holding;
        const dx = hand.x - from.x;
        const dy = hand.y - from.y;
        if (Math.hypot(dx, dy) > 1) this.holding.moved = true;
        canvas.previewDrawing?.(moveDrawing(drawing, dx, dy));
        canvas.setOverlay({ ring: { point: hand, active: true, size: 18 } });
        return false;
      }
    }
    if (down && this.handDrawing && this.lastHand && this.lastMiddle) {
      // A round line: from the middle of the last step to the middle of this one, through the
      // point between them, so a few readings a second do not leave corners.
      const middle = {
        x: (this.lastHand.x + hand.x) / 2,
        y: (this.lastHand.y + hand.y) / 2,
      };
      let from = this.lastMiddle;
      for (const point of curvePoints(from, this.lastHand, middle)) {
        this.stroke(canvas, from, point);
        from = point;
      }
      this.lastMiddle = middle;
    } else if (down) {
      this.stroke(canvas, hand, hand);
      this.lastMiddle = hand;
    } else {
      this.endHand(canvas);
    }
    this.handDrawing = down;
    this.lastHand = down ? hand : null;
    // The ring shows where the pen is; with the pen up it is wider the further apart the
    // fingers are, so the pinch can be seen closing.
    const open =
      settings.handMode === 'pinch' && !down ? Math.min(40, (this.pinchSeen ?? 0) * 40) : 0;
    // The ring is a little ahead of a fast hand, in the brush's colour and size.
    canvas.setOverlay({
      ring: {
        point: this.filter.predict(lookAhead) ?? hand,
        active: down,
        size: canvas.options.paint.size / 2 + open,
        color: canvas.options.paint.color,
      },
    });
    return down;
  }

  private pinchSeen: number | null = null;

  /** Whether the pen is down for this frame's hand. */
  private penFor(reading: LiveReading, pinch: number | null, settings: LiveSettings): boolean {
    this.pinchSeen = pinch;
    if (settings.handMode === 'pinch') {
      return pinchDown(this.handDown, pinch, settings.pinch ?? defaultPinch);
    }
    // A clear V of two fingers opens the wheel of colours: it does not paint. Any other hand but
    // an open one paints; the change has to be seen in two frames in a row.
    const wants =
      reading.gesture !== 'open' &&
      reading.gesture !== 'none' &&
      !(reading.hand && vSign(reading.hand));
    if (wants === this.handDown) {
      this.votes = 0;
      return this.handDown;
    }
    this.votes += 1;
    if (this.votes < 2) return this.handDown;
    this.votes = 0;
    return wants;
  }

  private lastHand: Point | null = null;
  /** The drawing the hand holds: as it was taken, where the hand took it, and if it moved. */
  private holding: { drawing: Drawing; from: Point; moved: boolean } | null = null;

  /** The hand lets the drawing go: where it is now becomes one step, if it moved. */
  private dropDrawing(canvas: LiveCanvas): void {
    if (this.holding?.moved) canvas.commitDrawing?.();
    this.holding = null;
  }

  private endHand(canvas: LiveCanvas): void {
    this.dropDrawing(canvas);
    // The last half step, so the line ends where the hand was.
    if (this.handDrawing && this.lastMiddle && this.lastHand) {
      this.stroke(canvas, this.lastMiddle, this.lastHand);
    }
    this.lastMiddle = null;
    if (this.handDrawing) {
      const { brush, paint } = canvas.options;
      canvas.commitLive(
        this.erasing ? { tool: 'erase' } : { tool: 'brush', style: brush, color: paint.color },
      );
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
