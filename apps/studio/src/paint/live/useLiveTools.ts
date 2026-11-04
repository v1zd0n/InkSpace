import { announce } from '@ssb/a11y';
import { type Gesture, type Mood, pinchRatio, type Point } from '@ssb/paint';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { liveTools, type PaintEngine, type PaintTool } from '../PaintEngine';
import { LiveDriver, type LiveReport, type LiveSettings } from './liveDriver';
import { createBrowserLiveSource, type LiveProblem, type LiveSource } from './liveSource';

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
) {
  const { t } = useTranslation();
  const [camera, setCamera] = useState<DeviceState>('off');
  const [microphone, setMicrophone] = useState<DeviceState>('off');
  const [report, setReport] = useState<LiveReport>(quietReport);
  const [settings, setSettings] = useState<LiveSettings>({
    handPaused: false,
    smoothing: 0.5,
    handMode: 'pinch',
    reach: 0.15,
    voiceMode: 'paint',
  });
  const [followMood, setFollowMood] = useState(true);
  const sourceRef = useRef<LiveSource | null>(null);
  const driverRef = useRef(new LiveDriver());
  const settingsRef = useRef(settings);
  const followRef = useRef(followMood);
  const reportRef = useRef(report);

  useEffect(() => {
    settingsRef.current = settings;
    followRef.current = followMood;
  }, [settings, followMood]);

  const source = () => (sourceRef.current ??= makeSource());

  useEffect(
    () => () => {
      sourceRef.current?.dispose();
      sourceRef.current = null;
    },
    [],
  );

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

  const active = liveTools.has(tool);
  const running = Boolean(engine) && (active || camera === 'on');

  useEffect(() => {
    if (!engine || !running) return;
    let frame = 0;
    const driver = driverRef.current;
    const loop = (now: number) => {
      // The face is read only for the tools that paint in the mood's colour (the hand is quicker).
      const tool = engine.options.tool;
      const face = followRef.current && (tool === 'particles' || tool === 'voice');
      const reading = sourceRef.current?.read(now, { face }) ?? {
        hand: null,
        gesture: 'none' as Gesture,
        mood: 'neutral' as Mood,
        sound: { bass: 0, mid: 0, treble: 0, total: 0 },
      };
      const next: LiveReport = liveTools.has(tool)
        ? driver.frame(engine, reading, settingsRef.current, followRef.current, now)
        : {
            handVisible: reading.hand !== null,
            gesture: reading.gesture,
            mood: reading.mood,
            painting: false,
            pinch: reading.hand ? pinchRatio(reading.hand) : null,
            holding: null,
          };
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

  // The hand takes a drawing and lets it go: said once each.
  const held = useRef<string | null>(null);
  useEffect(() => {
    if (report.holding === held.current) return;
    if (report.holding) announce(t('paint.live.hand.holding', { name: report.holding }));
    else if (held.current) announce(t('paint.live.hand.dropped', { name: held.current }));
    held.current = report.holding;
  }, [report.holding, t]);

  // Say what matters while a camera tool is in use: the hand coming and going, and the mood.
  const lastSaid = useRef({ hand: false, mood: 'neutral' as Mood, at: 0 });
  useEffect(() => {
    if (camera !== 'on' || !active) return;
    const said = lastSaid.current;
    const now = Date.now();
    if (report.handVisible !== said.hand && now - said.at > 1500) {
      said.hand = report.handVisible;
      said.at = now;
      announce(t(report.handVisible ? 'paint.live.hand.seen' : 'paint.live.hand.lost'));
    }
    // The mood matters to the tools that paint in its colour.
    if (followMood && tool !== 'hand' && report.mood !== said.mood) {
      said.mood = report.mood;
      announce(t('paint.live.moodNow', { mood: t(`paint.live.mood.${report.mood}`) }));
    }
  }, [report, camera, active, followMood, tool, t]);

  return {
    camera,
    microphone,
    toggleCamera,
    toggleMicrophone,
    report,
    settings,
    setSettings,
    followMood,
    setFollowMood,
  };
}

export type LiveTools = ReturnType<typeof useLiveTools>;
