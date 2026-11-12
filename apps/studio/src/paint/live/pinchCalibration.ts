import { type PinchThresholds, pinchThresholdsFrom } from '@ssb/paint';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

/**
 * Setting the pinch for one person's hand: the fingers held apart for a moment, then pinched for
 * a moment; the pen then goes down and lifts between the two (`pinchThresholdsFrom`). Pure steps,
 * fed with the pinch of each frame; the result is kept in this browser.
 */

export type CalibrationStep = 'apart' | 'pinched' | 'done' | 'failed';

export interface Calibration {
  step: CalibrationStep;
  /** When the step began, in milliseconds. */
  since: number;
  apart: number[];
  pinched: number[];
  result: PinchThresholds | null;
}

/** How long each step measures, in milliseconds. */
export const calibrationTime = 1500;

export function startCalibration(time: number): Calibration {
  return { step: 'apart', since: time, apart: [], pinched: [], result: null };
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** The calibration one frame on, with this frame's pinch (null without a hand). */
export function stepCalibration(
  calibration: Calibration,
  pinch: number | null,
  time: number,
): Calibration {
  const { step } = calibration;
  if (step === 'done' || step === 'failed') return calibration;
  const samples = pinch === null ? [] : [pinch];
  const next =
    step === 'apart'
      ? { ...calibration, apart: [...calibration.apart, ...samples] }
      : { ...calibration, pinched: [...calibration.pinched, ...samples] };
  if (time - calibration.since < calibrationTime) return next;
  if (step === 'apart') return { ...next, step: 'pinched', since: time };
  const apart = median(next.apart);
  const pinched = median(next.pinched);
  const result = apart !== null && pinched !== null ? pinchThresholdsFrom(apart, pinched) : null;
  return { ...next, step: result ? 'done' : 'failed', since: time, result };
}

const storageKey = 'ssb.paint.pinch';

/** The pinch kept for this browser's hand, if it was set. */
export function loadPinch(): PinchThresholds | null {
  const kept = readStorage(safeLocalStorage(), storageKey);
  if (!kept) return null;
  try {
    const value = JSON.parse(kept) as Partial<PinchThresholds>;
    if (typeof value.close !== 'number' || typeof value.open !== 'number') return null;
    if (!(value.close > 0 && value.open > value.close && value.open < 3)) return null;
    return { close: value.close, open: value.open };
  } catch {
    return null;
  }
}

/** Keeps the pinch for this browser's hand (null forgets it). */
export function savePinch(pinch: PinchThresholds | null): void {
  // Storage may be blocked (a private window): then the pinch lasts until the page closes.
  writeStorage(safeLocalStorage(), storageKey, pinch ? JSON.stringify(pinch) : '');
}

const tutorialKey = 'ssb.paint.handTutorial';

/** Whether this browser has gone through the hand's first steps. */
export function tutorialDone(): boolean {
  return readStorage(safeLocalStorage(), tutorialKey) === 'done';
}

export function saveTutorialDone(done: boolean): void {
  writeStorage(safeLocalStorage(), tutorialKey, done ? 'done' : '');
}
