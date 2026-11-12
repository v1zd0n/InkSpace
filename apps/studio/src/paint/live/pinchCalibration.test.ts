import { afterEach, describe, expect, it } from 'vitest';

import {
  calibrationTime,
  loadPinch,
  savePinch,
  saveTutorialDone,
  startCalibration,
  stepCalibration,
  tutorialDone,
} from './pinchCalibration';

/** Feeds the same pinch for one step's time, frame by frame. */
function hold(
  calibration: ReturnType<typeof startCalibration>,
  pinch: number | null,
  from: number,
) {
  let current = calibration;
  for (let time = from; time <= from + calibrationTime; time += 50) {
    current = stepCalibration(current, pinch, time);
  }
  return current;
}

describe('setting the pinch for one hand', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('measures the fingers apart, then pinched, and sets the edges between', () => {
    let calibration = startCalibration(0);
    expect(calibration.step).toBe('apart');
    calibration = hold(calibration, 0.9, 0);
    expect(calibration.step).toBe('pinched');
    calibration = hold(calibration, 0.1, calibrationTime + 50);
    expect(calibration.step).toBe('done');
    expect(calibration.result?.close).toBeCloseTo(0.364);
    expect(calibration.result?.open).toBeCloseTo(0.5);
    // Done is done: more frames change nothing.
    expect(stepCalibration(calibration, 0.5, 99999)).toBe(calibration);
  });

  it('fails when apart and pinched look the same, or no hand was seen', () => {
    const same = hold(hold(startCalibration(0), 0.3, 0), 0.25, calibrationTime + 50);
    expect(same.step).toBe('failed');
    expect(same.result).toBeNull();
    const none = hold(hold(startCalibration(0), null, 0), null, calibrationTime + 50);
    expect(none.step).toBe('failed');
  });

  it('keeps the pinch and the first steps in this browser', () => {
    expect(loadPinch()).toBeNull();
    savePinch({ close: 0.3, open: 0.45 });
    expect(loadPinch()).toEqual({ close: 0.3, open: 0.45 });
    savePinch(null);
    expect(loadPinch()).toBeNull();
    localStorage.setItem('ssb.paint.pinch', '{"close": 0.5, "open": 0.2}');
    expect(loadPinch()).toBeNull();
    localStorage.setItem('ssb.paint.pinch', 'not json');
    expect(loadPinch()).toBeNull();
    expect(tutorialDone()).toBe(false);
    saveTutorialDone(true);
    expect(tutorialDone()).toBe(true);
  });
});
