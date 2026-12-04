import { announce } from '@ssb/a11y';
import {
  type Gesture,
  type Mood,
  moodColors,
  pinchRatio,
  type Point,
  voiceQuiet,
} from '@ssb/paint';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { liveTools, type PaintEngine, type PaintTool } from '../PaintEngine';
import type { WheelChoice } from './colourWheel';
import { LiveDriver, type LiveReport, type LiveSettings } from './liveDriver';
import { createBrowserLiveSource, type LiveProblem, type LiveSource } from './liveSource';
import {
  type Calibration,
  loadPinch,
  saveTutorialDone,
  savePinch,
  startCalibration,
  stepCalibration,
  tutorialDone,
} from './pinchCalibration';
import { loadMoodPalette, type MoodPalette, saveMoodPalette } from './moodPalette';
import { sizeFromPitch, steadyPitch } from './voicePitch';

let makeSource: () => LiveSource = createBrowserLiveSource;

/** Tests replace the camera and the microphone with their own readings. */
export function setLiveSourceFactory(factory: () => LiveSource): () => void {
  const before = makeSource;
  makeSource = factory;
  return () => {
    makeSource = before;
  };
}

export type DeviceState = 'off' | 'starting' | 'on' | LiveProblem;

const quietReport: LiveReport = {
  handVisible: false,
  gesture: 'none',
  mood: 'neutral',
  painting: false,
  pinch: null,
  holding: null,
  hint: null,
  wheel: 'closed',
};

/** The bones of a hand between its 21 points, for the picture of the hand over the camera's. */
const bones: readonly [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

/**
 * The hand the camera sees, drawn over its picture: the bones, the tips of the thumb and the
 * index finger, and the line between them – green while the pen is down.
 */
export function drawHand(
  canvas: HTMLCanvasElement,
  hand: readonly Point[] | null,
  down: boolean,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  if (!hand || hand.length < 21) return;
  // The picture is a mirror: so is the hand drawn over it.
  const at = (index: number) => ({ x: (1 - hand[index]!.x) * width, y: hand[index]!.y * height });
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  for (const [from, to] of bones) {
    const a = at(from);
    const b = at(to);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  const thumb = at(4);
  const index = at(8);
  ctx.lineWidth = 4;
  ctx.strokeStyle = down ? '#16a34a' : '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(thumb.x, thumb.y);
  ctx.lineTo(index.x, index.y);
  ctx.stroke();
  ctx.fillStyle = down ? '#16a34a' : '#f59e0b';
  for (const tip of [thumb, index]) {
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The first steps with the hand, each ticked off once it is seen. */
export interface HandTutorial {
  hand: boolean;
  pinch: boolean;
  lift: boolean;
}

const freshTutorial: HandTutorial = { hand: false, pinch: false, lift: false };

/** Milliseconds between two spoken hints about where the hand should be. */
const hintPause = 3000;

export interface LiveExtras {
  enabled?: boolean;
  /** The colours of the hand's wheel (the site's first). */
  colours?: readonly string[];
  /** The hand chose on its wheel of colours. */
  onChoice?: (choice: WheelChoice) => void;
  /** The voice's pitch chose a brush size ("Размерът следва гласа"). */
  onSize?: (size: number) => void;
  /** The face's mood chose a colour ("Цветът следва емоцията"). */
  onColour?: (colour: string) => void;
}

/** The brush sizes the voice's pitch spreads over: a deep voice the thickest. */
export const voiceSizes = { smallest: 2, biggest: 60 } as const;
/** Milliseconds between two sizes the voice sets, so the brush does not flicker. */
const sizePause = 150;

/**
 * The camera, the microphone and the frame loop of the live tools. The loop runs only while a
 * live tool is chosen or the camera is on; both devices stop when the paint mode is left.
 */
export function useLiveTools(
  engine: PaintEngine | null,
  tool: PaintTool,
  videoRef: RefObject<HTMLVideoElement | null>,
  /** Where the hand the camera sees is drawn, over its picture. */
  handRef?: RefObject<HTMLCanvasElement | null>,
  extras: LiveExtras = {},
) {
  const { t } = useTranslation();
  const enabled = extras.enabled ?? true;
  const [camera, setCamera] = useState<DeviceState>('off');
  const [microphone, setMicrophone] = useState<DeviceState>('off');
  const [report, setReport] = useState<LiveReport>(quietReport);
  const [settings, setSettings] = useState<LiveSettings>({
    handPaused: false,
    smoothing: 0.5,
    handMode: 'pinch',
    reach: 0.15,
    voiceMode: 'paint',
    pinch: loadPinch(),
  });
  const [calibration, setCalibration] = useState<Calibration | null>(null);
  const calibrationRef = useRef<Calibration | null>(null);
  const [tutorial, setTutorial] = useState<HandTutorial>(freshTutorial);
  const [showTutorial, setShowTutorial] = useState(() => !tutorialDone());
  const tutorialOnRef = useRef(showTutorial);
  useEffect(() => {
    tutorialOnRef.current = showTutorial;
  }, [showTutorial]);
  const extrasRef = useRef(extras);
  useEffect(() => {
    extrasRef.current = extras;
  });
  // The brush's colour follows the mood of the face, for every tool (it needs the camera).
  const [followMood, setFollowMood] = useState(false);
  // The brush's size follows how high the voice is (it needs the microphone).
  const [sizeByVoice, setSizeByVoice] = useState(false);
  const sizeByVoiceRef = useRef(sizeByVoice);
  // The colour of each mood: the person's own, kept in this browser, or the usual ones.
  const [moodPalette, setMoodPalette] = useState<MoodPalette>(loadMoodPalette);
  const paletteRef = useRef(moodPalette);
  // The size the hand kept when it said "stop", to be said once.
  const sizingDoneRef = useRef<number | null>(null);
  const voiceSize = useRef({ pitch: null as number | null, size: 0, at: -Infinity });
  const sourceRef = useRef<LiveSource | null>(null);
  const driverRef = useRef(new LiveDriver());
  const settingsRef = useRef(settings);
  const followRef = useRef(followMood);
  const reportRef = useRef(report);

  useEffect(() => {
    settingsRef.current = settings;
    followRef.current = followMood;
    sizeByVoiceRef.current = sizeByVoice;
    paletteRef.current = moodPalette;
  }, [settings, followMood, sizeByVoice, moodPalette]);

  const source = () => (sourceRef.current ??= makeSource());

  useEffect(() => {
    if (!enabled) return;
    return () => {
      sourceRef.current?.dispose();
      sourceRef.current = null;
    };
  }, [enabled]);

  const toggleCamera = useCallback(async () => {
    if (camera === 'on' || camera === 'starting') {
      source().stopCamera();
      setCamera('off');
      announce(t('paint.live.camera.stopped'));
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    setCamera('starting');
    announce(t('paint.live.camera.starting'));
    const problem = await source().startCamera(video);
    setCamera(problem ?? 'on');
    announce(t(problem ? `paint.live.camera.problem.${problem}` : 'paint.live.camera.started'));
  }, [camera, t, videoRef]);

  const toggleMicrophone = useCallback(async () => {
    if (microphone === 'on' || microphone === 'starting') {
      source().stopMicrophone();
      setMicrophone('off');
      announce(t('paint.live.microphone.stopped'));
      return;
    }
    setMicrophone('starting');
    const problem = await source().startMicrophone();
    setMicrophone(problem ?? 'on');
    announce(
      t(problem ? `paint.live.microphone.problem.${problem}` : 'paint.live.microphone.started'),
    );
  }, [microphone, t]);

  /** Turns the colour by the mood on or off; on, it turns the camera on too. */
  const chooseFollowMood = useCallback(
    (on: boolean) => {
      setFollowMood(on);
      announce(t(on ? 'paint.live.byMood.on' : 'paint.live.byMood.off'));
      if (on && camera !== 'on' && camera !== 'starting') void toggleCamera();
    },
    [camera, t, toggleCamera],
  );

  /** Turns the size by the voice on or off; on, it turns the microphone on too. */
  const chooseSizeByVoice = useCallback(
    (on: boolean) => {
      setSizeByVoice(on);
      voiceSize.current = { pitch: null, size: 0, at: -Infinity };
      announce(t(on ? 'paint.live.byPitch.on' : 'paint.live.byPitch.off'));
      if (on && microphone !== 'on' && microphone !== 'starting') void toggleMicrophone();
    },
    [microphone, t, toggleMicrophone],
  );

  const active = liveTools.has(tool);
  const running =
    enabled &&
    Boolean(engine) &&
    (active || camera === 'on' || (sizeByVoice && microphone === 'on'));

  useEffect(() => {
    if (!engine || !running) return;
    let frame = 0;
    const driver = driverRef.current;
    const loop = (now: number) => {
      // The face is read only when the colour follows the mood (the hand alone is quicker).
      const tool = engine.options.tool;
      const face = followRef.current;
      const reading = sourceRef.current?.read(now, { face, pitch: sizeByVoiceRef.current }) ?? {
        hand: null,
        gesture: 'none' as Gesture,
        mood: 'neutral' as Mood,
        sound: { bass: 0, mid: 0, treble: 0, total: 0 },
      };
      // While the pinch is being set, the hand does not paint.
      const calibrating = calibrationRef.current;
      const settings = {
        ...settingsRef.current,
        wheelColours: extrasRef.current.colours,
        moodColours: paletteRef.current,
        handPaused: settingsRef.current.handPaused || calibrating !== null,
      };
      const next: LiveReport = liveTools.has(tool)
        ? driver.frame(engine, reading, settings, followRef.current, now)
        : {
            handVisible: reading.hand !== null,
            gesture: reading.gesture,
            mood: reading.mood,
            painting: false,
            pinch: reading.hand ? pinchRatio(reading.hand) : null,
            holding: null,
            hint: null,
            wheel: 'closed',
          };
      // A voice heard sets the brush's size by how high it is.
      if (sizeByVoiceRef.current && reading.sound.total > voiceQuiet) {
        const kept = voiceSize.current;
        const pitch = steadyPitch(kept.pitch, reading.pitch ?? null);
        kept.pitch = pitch;
        if (pitch !== null) {
          const size = sizeFromPitch(pitch, voiceSizes.smallest, voiceSizes.biggest);
          if (Math.abs(size - kept.size) >= 2 && now - kept.at >= sizePause) {
            kept.size = size;
            kept.at = now;
            extrasRef.current.onSize?.(size);
          }
        }
      }
      // The fingers set the brush's size; an open hand keeps it.
      if (next.size !== undefined && next.size !== engine.options.paint.size) {
        extrasRef.current.onSize?.(next.size);
      }
      if (next.sizingDone) {
        settingsRef.current = { ...settingsRef.current, sizing: false };
        setSettings((current) => ({ ...current, sizing: false }));
        sizingDoneRef.current = engine.options.paint.size;
      }
      if (next.chosen) {
        choseAt.current = now;
        extrasRef.current.onChoice?.(next.chosen);
      }
      if (calibrating) {
        const stepped = stepCalibration(
          calibrating,
          reading.hand ? pinchRatio(reading.hand) : null,
          now,
        );
        calibrationRef.current =
          stepped.step === 'done' || stepped.step === 'failed' ? null : stepped;
        if (stepped.step !== calibrating.step) setCalibration(stepped);
        if (stepped.step === 'done' && stepped.result) {
          // Kept for this browser's hand.
          const result = stepped.result;
          savePinch(result);
          setSettings((current) => ({ ...current, pinch: result }));
        }
      }
      // The first steps with the hand, ticked off as they are seen.
      if (tutorialOnRef.current && tool === 'hand' && next.handVisible) {
        setTutorial((current) => {
          const ticked = {
            hand: true,
            pinch: current.pinch || next.painting,
            lift: current.lift || (current.pinch && !next.painting),
          };
          return ticked.pinch === current.pinch && ticked.lift === current.lift && current.hand
            ? current
            : ticked;
        });
      }
      const hand = handRef?.current;
      if (hand) drawHand(hand, reading.hand, next.painting);
      const before = reportRef.current;
      // The pinch in tenths: enough to show it closing, without a new render every frame.
      const tenths = (value: number | null) => (value === null ? null : Math.round(value * 10));
      if (
        next.handVisible !== before.handVisible ||
        next.gesture !== before.gesture ||
        next.mood !== before.mood ||
        next.painting !== before.painting ||
        next.holding !== before.holding ||
        next.hint !== before.hint ||
        next.wheel !== before.wheel ||
        next.otherHand !== before.otherHand ||
        tenths(next.pinch) !== tenths(before.pinch)
      ) {
        reportRef.current = next;
        setReport(next);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      driver.finish(engine);
    };
  }, [engine, running, handRef]);

  const choseAt = useRef(-Infinity);

  /** Sets the pinch for this hand: fingers apart, then pinched, a moment each. */
  const calibrate = useCallback(() => {
    if (camera !== 'on') return;
    const started = startCalibration(performance.now());
    calibrationRef.current = started;
    setCalibration(started);
  }, [camera]);

  /** Forgets the pinch set for this hand: the usual one again. */
  const resetPinch = useCallback(() => {
    savePinch(null);
    setSettings((current) => ({ ...current, pinch: null }));
    setCalibration(null);
    announce(t('paint.live.calibrate.reset'));
  }, [t]);

  // Each step of setting the pinch is said.
  useEffect(() => {
    if (calibration) announce(t(`paint.live.calibrate.${calibration.step}`));
  }, [calibration, t]);

  /** Opens the wheel of colours around the hand (by voice); false without a hand in view. */
  const openWheel = useCallback(() => {
    const opened = driverRef.current.openWheel(performance.now());
    if (!opened) announce(t('paint.live.wheel.noHand'));
    return opened;
  }, [t]);

  // The wheel opens and closes: said (a choice says itself, where it is made).
  const wheelBefore = useRef(report.wheel);
  useEffect(() => {
    const before = wheelBefore.current;
    wheelBefore.current = report.wheel;
    if (report.wheel === 'open' && before !== 'open') announce(t('paint.live.wheel.open'));
    else if (
      report.wheel === 'closed' &&
      before === 'open' &&
      performance.now() - choseAt.current > 500
    ) {
      announce(t('paint.live.wheel.closed'));
    }
  }, [report.wheel, t]);

  // Where the hand should be, said politely and not too often.
  const hintSaid = useRef({ hint: null as string | null, at: -Infinity });
  useEffect(() => {
    if (camera !== 'on' || tool !== 'hand' || !report.hint) return;
    const said = hintSaid.current;
    const now = performance.now();
    if (report.hint === said.hint && now - said.at < hintPause * 3) return;
    if (now - said.at < hintPause) return;
    hintSaid.current = { hint: report.hint, at: now };
    announce(t(`paint.live.hint.${report.hint}`));
  }, [report.hint, camera, tool, t]);

  // The first steps with the hand: each one said once it is ticked off.
  const tutorialSaid = useRef<HandTutorial>(freshTutorial);
  useEffect(() => {
    const said = tutorialSaid.current;
    tutorialSaid.current = tutorial;
    if (tutorial.lift && !said.lift) {
      saveTutorialDone(true);
      announce(t('paint.live.tutorial.done'));
    } else if (tutorial.pinch && !said.pinch) announce(t('paint.live.tutorial.nextLift'));
    else if (tutorial.hand && !said.hand) announce(t('paint.live.tutorial.nextPinch'));
  }, [tutorial, t]);

  /** Shows the first steps again (from the start), or hides them. */
  const toggleTutorial = useCallback(() => {
    setShowTutorial((shown) => {
      if (!shown) {
        setTutorial(freshTutorial);
        tutorialSaid.current = freshTutorial;
      }
      return !shown;
    });
  }, []);

  // The hand takes a drawing and lets it go: said once each.
  const held = useRef<string | null>(null);
  useEffect(() => {
    if (report.holding === held.current) return;
    if (report.holding) announce(t('paint.live.hand.holding', { name: report.holding }));
    else if (held.current) announce(t('paint.live.hand.dropped', { name: held.current }));
    held.current = report.holding;
  }, [report.holding, t]);

  // Say what matters while the camera is on: the hand coming and going (for a camera tool), and
  // the mood when the colour follows it.
  const lastSaid = useRef({ hand: false, mood: 'neutral' as Mood, at: 0 });
  useEffect(() => {
    if (camera !== 'on') return;
    const said = lastSaid.current;
    const now = Date.now();
    if (active && report.handVisible !== said.hand && now - said.at > 1500) {
      said.hand = report.handVisible;
      said.at = now;
      announce(t(report.handVisible ? 'paint.live.hand.seen' : 'paint.live.hand.lost'));
    }
    if (followMood && report.mood !== said.mood) {
      said.mood = report.mood;
      announce(t('paint.live.moodNow', { mood: t(`paint.live.mood.${report.mood}`) }));
    }
  }, [report, camera, active, followMood, t]);

  // The colour follows the mood: a new mood the camera is sure of gives the brush its colour
  // (a calm face keeps the colour there is).
  useEffect(() => {
    if (!followMood || camera !== 'on' || report.mood === 'neutral') return;
    extrasRef.current.onColour?.(moodPalette[report.mood]);
  }, [followMood, camera, report.mood, moodPalette]);

  /** People choose the colour of a mood; kept in this browser. */
  const setMoodColour = useCallback((mood: keyof MoodPalette, colour: string) => {
    setMoodPalette((current) => {
      const next = { ...current, [mood]: colour.toLowerCase() };
      saveMoodPalette(next);
      return next;
    });
  }, []);

  /** The usual colours of the moods again. */
  const resetMoodColours = useCallback(() => {
    setMoodPalette(moodColors);
    saveMoodPalette(moodColors);
    announce(t('paint.live.byMood.reset'));
  }, [t]);

  /**
   * The fingers set the brush's size until an open hand says "stop" (the hand paints again
   * then). It needs the camera, which comes on with it.
   */
  const toggleSizing = useCallback(() => {
    const on = !settingsRef.current.sizing;
    settingsRef.current = { ...settingsRef.current, sizing: on };
    setSettings((current) => ({ ...current, sizing: on }));
    announce(t(on ? 'paint.live.pinchSize.started' : 'paint.live.pinchSize.stopped'));
    if (on && camera !== 'on' && camera !== 'starting') void toggleCamera();
  }, [camera, t, toggleCamera]);

  // The size the hand kept is said once it says "stop".
  useEffect(() => {
    const size = sizingDoneRef.current;
    if (settings.sizing || size === null) return;
    sizingDoneRef.current = null;
    announce(t('paint.live.pinchSize.kept', { size }));
  }, [settings.sizing, t]);

  return {
    camera,
    microphone,
    toggleCamera,
    toggleMicrophone,
    report,
    settings,
    setSettings,
    followMood,
    setFollowMood: chooseFollowMood,
    sizeByVoice,
    setSizeByVoice: chooseSizeByVoice,
    moodPalette,
    setMoodColour,
    resetMoodColours,
    toggleSizing,
    calibration,
    calibrate,
    resetPinch,
    tutorial,
    showTutorial,
    toggleTutorial,
    openWheel,
  };
}

export type LiveTools = ReturnType<typeof useLiveTools>;
