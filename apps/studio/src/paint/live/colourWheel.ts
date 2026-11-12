import type { Gesture, Point } from '@ssb/paint';

/**
 * A wheel of colours (and a thicker and a thinner brush) that the hand opens without touching
 * anything: holding up two fingers in a clear V for a moment fills a ring, then the choices stand
 * around the hand; pointing at one and pinching chooses it, an open hand closes the wheel. Pure
 * logic: the driver feeds it each frame, the engine draws it.
 */

export type WheelChoice = { kind: 'colour'; colour: string } | { kind: 'size'; step: 1 | -1 };

export interface WheelState {
  phase: 'closed' | 'opening' | 'open';
  /** When the phase began, in milliseconds. */
  since: number;
  /** The middle of the wheel on the painting (where the hand was when it began to open). */
  centre: Point | null;
  /** The choice pointed at, by its place on the wheel; null for none. */
  hovered: number | null;
}

/** How long two fingers are held up before the wheel opens, in milliseconds. */
export const holdToOpen = 800;

export const closedWheel: WheelState = { phase: 'closed', since: 0, centre: null, hovered: null };

/** The choices on the wheel: up to eight colours, then a thicker and a thinner brush. */
export function wheelChoices(colours: readonly string[]): WheelChoice[] {
  const unique = [...new Set(colours.map((colour) => colour.toLowerCase()))].slice(0, 8);
  return [
    ...unique.map((colour) => ({ kind: 'colour' as const, colour })),
    { kind: 'size', step: 1 },
    { kind: 'size', step: -1 },
  ];
}

/** The radius of the wheel on a painting, in its pixels. */
export function wheelRadius(size: { width: number; height: number }): number {
  return Math.max(40, Math.min(size.width, size.height) * 0.14);
}

/** Where the choice at `slot` of `count` stands: around the middle, the first one on top. */
export function slotPoint(centre: Point, slot: number, count: number, radius: number): Point {
  const angle = -Math.PI / 2 + (slot / count) * Math.PI * 2;
  return { x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius };
}

/** The choice a point is on: the nearest by angle, once it is away from the middle. */
export function slotAt(centre: Point, point: Point, count: number, radius: number): number | null {
  const dx = point.x - centre.x;
  const dy = point.y - centre.y;
  if (count <= 0 || Math.hypot(dx, dy) < radius * 0.45) return null;
  const angle = Math.atan2(dy, dx) + Math.PI / 2;
  const turn = (((angle / (Math.PI * 2)) % 1) + 1) % 1;
  return Math.round(turn * count) % count;
}

export interface WheelInput {
  gesture: Gesture;
  /** Where the hand points on the painting; null without a hand. */
  point: Point | null;
  /** The thumb and the index finger are pinched. */
  pinched: boolean;
  time: number;
  count: number;
  radius: number;
}

export interface WheelStep {
  state: WheelState;
  /** The choice made this frame (the wheel closes). */
  chosen?: number;
  /** The wheel opened this frame. */
  opened?: boolean;
  /** The wheel was closed without a choice this frame. */
  closed?: boolean;
}

/** The wheel one frame on. */
export function stepWheel(state: WheelState, input: WheelInput): WheelStep {
  const { gesture, point, pinched, time, count, radius } = input;
  if (!point) {
    // The hand left the camera: an opening wheel stops; an open one waits for it.
    return state.phase === 'opening' ? { state: closedWheel } : { state };
  }
  if (state.phase === 'closed') {
    return gesture === 'peace'
      ? { state: { phase: 'opening', since: time, centre: point, hovered: null } }
      : { state };
  }
  if (state.phase === 'opening') {
    if (gesture !== 'peace') return { state: closedWheel };
    if (time - state.since < holdToOpen) return { state };
    return { state: { ...state, phase: 'open', since: time }, opened: true };
  }
  if (gesture === 'open') return { state: closedWheel, closed: true };
  const hovered = slotAt(state.centre ?? point, point, count, radius);
  // Pinching moves the point between the fingers: the choice is the one pointed at before.
  const pick = state.hovered ?? hovered;
  if (pinched && pick !== null) return { state: closedWheel, chosen: pick };
  return { state: hovered === state.hovered ? state : { ...state, hovered } };
}

/** How far the ring of an opening wheel is filled, 0–1. */
export function openingProgress(state: WheelState, time: number): number {
  if (state.phase === 'open') return 1;
  if (state.phase === 'closed') return 0;
  return Math.min(1, Math.max(0, (time - state.since) / holdToOpen));
}
