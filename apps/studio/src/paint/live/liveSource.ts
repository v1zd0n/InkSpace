import {
  type Gesture,
  gestureOf,
  type HandPoint,
  type Mood,
  moodFromFace,
  silence,
  type SoundLevels,
  soundLevels,
  steadyMood,
} from '@ssb/paint';

import { pitchOf } from './voicePitch';

/** What the camera and the microphone see and hear right now. */
export interface LiveReading {
  /** The 21 points of the first hand (0–1 of the camera picture, with depth), or null without one. */
  hand: HandPoint[] | null;
  gesture: Gesture;
  mood: Mood;
  sound: SoundLevels;
  /** How high the voice heard is, in hertz (null: no voice); read only when asked for. */
  pitch?: number | null;
}

/** Why the camera or the microphone could not start. */
export type LiveProblem = 'denied' | 'no-device' | 'unavailable';

/**
 * The camera (hand and face, with MediaPipe) and the microphone (loudness) of the paint mode.
 * The studio serves MediaPipe's runtime and models itself (`/vision`, scripts/vision-files.mjs);
 * the pictures and the sound never leave the browser.
 */
export interface LiveSource {
  startCamera(video: HTMLVideoElement): Promise<LiveProblem | null>;
  stopCamera(): void;
  startMicrophone(): Promise<LiveProblem | null>;
  stopMicrophone(): void;
  /**
   * The newest reading; reads the camera frame and the microphone when it is called. The face is
   * read only when `face` is asked for (the hand alone is quicker), and so is the voice's `pitch`.
   */
  read(now: number, options?: { face?: boolean; pitch?: boolean }): LiveReading;
  dispose(): void;
}

const problemOf = (error: unknown): LiveProblem => {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-device';
  return 'unavailable';
};

interface HandLandmarker {
  detectForVideo(
    video: HTMLVideoElement,
    time: number,
  ): { landmarks: { x: number; y: number; z?: number }[][] };
  close(): void;
}

interface FaceLandmarker {
  detectForVideo(
    video: HTMLVideoElement,
    time: number,
  ): { faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[] };
  close(): void;
}

/** MediaPipe (a big module) and its files, loaded when the camera is turned on the first time. */
async function vision() {
  const module = await import('@mediapipe/tasks-vision');
  const files = await module.FilesetResolver.forVisionTasks('/vision/wasm');
  return { module, files };
}

/**
 * The hand's model. It only reports a hand it is sure of (no hands in the curtains), and keeps
 * following one it has found with a little less certainty, so a fast hand is not lost.
 */
async function loadHand(): Promise<HandLandmarker> {
  const { module, files } = await vision();
  return module.HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/vision/hand_landmarker.task', delegate: 'GPU' },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  });
}

/** The face's model, loaded only when a tool first wants the mood (the hand starts sooner). */
async function loadFace(): Promise<FaceLandmarker> {
  const { module, files } = await vision();
  return module.FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/vision/face_landmarker.task', delegate: 'GPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
}

/** The camera and microphone of the browser. */
export function createBrowserLiveSource(): LiveSource {
  let video: HTMLVideoElement | null = null;
  let cameraStream: MediaStream | null = null;
  let micStream: MediaStream | null = null;
  let audio: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let bins: Uint8Array<ArrayBuffer> | null = null;
  // A longer piece of the sound for the pitch: a deep voice repeats itself only every 14 ms.
  let wave: AnalyserNode | null = null;
  let samples: Float32Array<ArrayBuffer> | null = null;
  let pitchFrame = 0;
  let hands: HandLandmarker | null = null;
  let faces: FaceLandmarker | null = null;
  let facesLoading = false;
  let lastFrame = -1;
  let faceFrame = 0;
  const recentMoods: Mood[] = [];
  let reading: LiveReading = { hand: null, gesture: 'none', mood: 'neutral', sound: silence };

  return {
    async startCamera(element) {
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          // As many frames a second as the camera gives: the hand follows more smoothly.
          video: { width: 640, height: 480, frameRate: { ideal: 60 }, facingMode: 'user' },
        });
      } catch (error) {
        return problemOf(error);
      }
      try {
        hands ??= await loadHand();
      } catch {
        cameraStream.getTracks().forEach((track) => track.stop());
        cameraStream = null;
        return 'unavailable';
      }
      video = element;
      element.srcObject = cameraStream;
      element.muted = true;
      element.playsInline = true;
      await element.play().catch(() => undefined);
      return null;
    },
    stopCamera() {
      cameraStream?.getTracks().forEach((track) => track.stop());
      cameraStream = null;
      if (video) video.srcObject = null;
      video = null;
      reading = { ...reading, hand: null, gesture: 'none', mood: 'neutral' };
    },
    async startMicrophone() {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (error) {
        return problemOf(error);
      }
      audio = new AudioContext();
      analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.7;
      wave = audio.createAnalyser();
      wave.fftSize = 2048;
      const input = audio.createMediaStreamSource(micStream);
      input.connect(analyser);
      input.connect(wave);
      bins = new Uint8Array(analyser.frequencyBinCount);
      samples = new Float32Array(wave.fftSize);
      return null;
    },
    stopMicrophone() {
      micStream?.getTracks().forEach((track) => track.stop());
      micStream = null;
      void audio?.close().catch(() => undefined);
      audio = null;
      analyser = null;
      bins = null;
      wave = null;
      samples = null;
      reading = { ...reading, sound: silence, pitch: null };
    },
    read(now, { face = true, pitch = false } = {}) {
      if (analyser && bins) {
        analyser.getByteFrequencyData(bins);
        reading = { ...reading, sound: soundLevels(bins) };
      }
      // The pitch takes a while to work out: every other frame is enough for the brush.
      pitchFrame += 1;
      if (pitch && wave && samples && audio && pitchFrame % 2 === 0) {
        wave.getFloatTimeDomainData(samples);
        reading = { ...reading, pitch: pitchOf(samples, audio.sampleRate) };
      }
      if (face && video && !faces && !facesLoading) {
        facesLoading = true;
        loadFace()
          .then((loaded) => {
            faces = loaded;
          })
          .catch(() => undefined)
          .finally(() => {
            facesLoading = false;
          });
      }
      if (video && hands && video.readyState >= 2 && video.currentTime !== lastFrame) {
        lastFrame = video.currentTime;
        try {
          const found = hands.detectForVideo(video, now).landmarks;
          const hand = found[0] ?? null;
          reading = { ...reading, hand, gesture: hand ? gestureOf(hand) : 'none' };
          // The face changes slowly: every third frame is enough.
          faceFrame += 1;
          if (face && faces && faceFrame % 3 === 0) {
            const scores = faces.detectForVideo(video, now).faceBlendshapes?.[0]?.categories ?? [];
            if (scores.length) {
              recentMoods.push(
                moodFromFace(
                  Object.fromEntries(scores.map((item) => [item.categoryName, item.score])),
                ),
              );
              if (recentMoods.length > 8) recentMoods.shift();
              reading = { ...reading, mood: steadyMood(recentMoods) };
            }
          }
        } catch {
          // A frame MediaPipe could not read (e.g. its time went backwards): skip it.
        }
      }
      return reading;
    },
    dispose() {
      this.stopCamera();
      this.stopMicrophone();
      hands?.close();
      faces?.close();
      hands = null;
      faces = null;
    },
  };
}
