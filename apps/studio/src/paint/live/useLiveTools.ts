import { announce } from '@ssb/a11y';
import type { Gesture, Mood } from '@ssb/paint';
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
};

/**
 * The camera, the microphone and the frame loop of the live tools. The loop runs only while a
 * live tool is chosen or the camera is on; both devices stop when the paint mode is left.
 */
export function useLiveTools(
  engine: PaintEngine | null,
  tool: PaintTool,
  videoRef: RefObject<HTMLVideoElement | null>,
) {
  const { t } = useTranslation();
  const [camera, setCamera] = useState<DeviceState>('off');
  const [microphone, setMicrophone] = useState<DeviceState>('off');
  const [report, setReport] = useState<LiveReport>(quietReport);
  const [settings, setSettings] = useState<LiveSettings>({
    handPaused: false,
    smoothing: 0.6,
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
      const reading = sourceRef.current?.read(now) ?? {
        hand: null,
        gesture: 'none' as Gesture,
        mood: 'neutral' as Mood,
        sound: { bass: 0, mid: 0, treble: 0, total: 0 },
      };
      const next = liveTools.has(engine.options.tool)
        ? driver.frame(engine, reading, settingsRef.current, followRef.current)
        : {
            handVisible: reading.hand !== null,
            gesture: reading.gesture,
            mood: reading.mood,
            painting: false,
          };
      const before = reportRef.current;
      if (
        next.handVisible !== before.handVisible ||
        next.gesture !== before.gesture ||
        next.mood !== before.mood ||
        next.painting !== before.painting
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
  }, [engine, running]);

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
