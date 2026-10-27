import {
  type Gesture,
  gestureOf,
  type Mood,
  moodFromFace,
  type Point,
  silence,
  type SoundLevels,
  soundLevels,
  steadyMood,
} from '@ssb/paint';

/** What the camera and the microphone see and hear right now. */
export interface LiveReading {
  /** The 21 points of the first hand (0–1 of the camera picture), or null without a hand. */
  hand: Point[] | null;
  gesture: Gesture;
  mood: Mood;
  sound: SoundLevels;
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
   * read only when `face` is asked for (the hand alone is quicker).
   */
  read(now: number, options?: { face?: boolean }): LiveReading;
  dispose(): void;
}

const problemOf = (error: unknown): LiveProblem => {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-device';
  return 'unavailable';
};

interface Landmarkers {
  hand: {
    detectForVideo(
      video: HTMLVideoElement,
      time: number,
    ): { landmarks: { x: number; y: number }[][] };
    close(): void;
  };
  face: {
    detectForVideo(
      video: HTMLVideoElement,
      time: number,
    ): { faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[] };
    close(): void;
  };
}

/** Loads MediaPipe (a big module) only when the camera is turned on for the first time. */
async function loadLandmarkers(): Promise<Landmarkers> {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks('/vision/wasm');
  const [hand, face] = await Promise.all([
    vision.HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/vision/hand_landmarker.task', delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 1,
    }),
    vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/vision/face_landmarker.task', delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
    }),
  ]);
  return { hand, face };
}

/** The camera and microphone of the browser. */
export function createBrowserLiveSource(): LiveSource {
  let video: HTMLVideoElement | null = null;
  let cameraStream: MediaStream | null = null;
  let micStream: MediaStream | null = null;
  let audio: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let bins: Uint8Array<ArrayBuffer> | null = null;
  let landmarkers: Landmarkers | null = null;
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
        landmarkers ??= await loadLandmarkers();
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
      audio.createMediaStreamSource(micStream).connect(analyser);
      bins = new Uint8Array(analyser.frequencyBinCount);
      return null;
    },
    stopMicrophone() {
      micStream?.getTracks().forEach((track) => track.stop());
      micStream = null;
      void audio?.close().catch(() => undefined);
      audio = null;
      analyser = null;
      bins = null;
      reading = { ...reading, sound: silence };
    },
    read(now, { face = true } = {}) {
      if (analyser && bins) {
        analyser.getByteFrequencyData(bins);
        reading = { ...reading, sound: soundLevels(bins) };
      }
      if (video && landmarkers && video.readyState >= 2 && video.currentTime !== lastFrame) {
        lastFrame = video.currentTime;
        try {
          const hands = landmarkers.hand.detectForVideo(video, now).landmarks;
          const hand = hands[0] ?? null;
          reading = { ...reading, hand, gesture: hand ? gestureOf(hand) : 'none' };
          // The face changes slowly: every third frame is enough.
          faceFrame += 1;
          if (face && faceFrame % 3 === 0) {
            const scores =
              landmarkers.face.detectForVideo(video, now).faceBlendshapes?.[0]?.categories ?? [];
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
      landmarkers?.hand.close();
      landmarkers?.face.close();
      landmarkers = null;
    },
  };
}
