import { announce } from '@ssb/a11y';
import { createListener, type Listener, type VoiceLanguage, voiceLanguages } from '@ssb/voice';
import { create } from 'zustand';

import { i18n } from '../i18n';
import { roomVoices, sendCaption, setVoice, shareMicrophone, useRoom } from './roomSession';

/**
 * The voice chat of a room: my microphone to everyone (or muted), everyone else's voice with a
 * loudness of its own, who is speaking (in words beside their name), and live captions – what I
 * say written down by the browser and shown to the others. It lives beside the room, not in its
 * panel, so closing the panel keeps the talk going.
 */

export type VoiceProblem = 'denied' | 'noMicrophone' | 'unsupported';

interface VoiceState {
  microphone: MediaStream | null;
  muted: boolean;
  problem: VoiceProblem | null;
  /** The others' voices, by who they are. */
  voices: Record<string, MediaStream>;
  /** How loud each person is played (0–1). */
  volumes: Record<string, number>;
  /** Who is speaking now (me too). */
  speaking: Record<string, boolean>;
  captions: boolean;
  join(): Promise<void>;
  setMuted(muted: boolean): void;
  leave(): void;
  setVolume(person: string, volume: number): void;
  setCaptions(on: boolean): void;
  reset(): void;
}

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key as never, { ...options });

/** How loud a voice must be to count as speaking (root mean square of the samples, 0–1). */
export const speakingLevel = 0.04;

/** The loudness of sound samples (0 for none). */
export function loudness(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index]!;
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}

/** Watches who speaks, where the browser can hear sound (an AudioContext). */
const listening = (() => {
  let context: AudioContext | null = null;
  const watched = new Map<string, { analyser: AnalyserNode; source: MediaStreamAudioSourceNode }>();
  let timer: ReturnType<typeof setInterval> | null = null;
  const samples = new Float32Array(512);

  const tick = () => {
    const speaking: Record<string, boolean> = {};
    for (const [id, { analyser }] of watched) {
      analyser.getFloatTimeDomainData(samples);
      speaking[id] = loudness(samples) > speakingLevel;
    }
    const before = useVoice.getState().speaking;
    const same =
      Object.keys(speaking).length === Object.keys(before).length &&
      Object.entries(speaking).every(([id, now]) => before[id] === now);
    if (!same) useVoice.setState({ speaking });
  };

  return {
    watch(id: string, stream: MediaStream | null) {
      watched.get(id)?.source.disconnect();
      watched.delete(id);
      if (stream && typeof AudioContext === 'function') {
        context ??= new AudioContext();
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        watched.set(id, { analyser, source });
      }
      if (watched.size > 0 && !timer) timer = setInterval(tick, 250);
      if (watched.size === 0 && timer) {
        clearInterval(timer);
        timer = null;
        useVoice.setState({ speaking: {} });
      }
    },
  };
})();

let captionListener: Listener | null = null;

function stopCaptions(): void {
  const listener = captionListener;
  captionListener = null;
  listener?.abort();
}

function startCaptions(): boolean {
  const language = (voiceLanguages as readonly string[]).includes(i18n.language)
    ? (i18n.language as VoiceLanguage)
    : 'bg';
  const listener = createListener({
    language,
    continuous: true,
    // Muted, nothing I say goes to the others – not in words either.
    onInterim: (text) => {
      if (!useVoice.getState().muted) sendCaption(text, false);
    },
    onPhrase: ([text]) => {
      if (!text || useVoice.getState().muted) return;
      sendCaption(text, true);
      void useRoom
        .getState()
        .say(text, 'caption')
        .catch(() => undefined);
    },
    onError: (code) => {
      if (code !== 'not-allowed' && code !== 'service-not-allowed') return;
      useVoice.setState({ captions: false });
      stopCaptions();
      announce(t('rooms.captions.denied'));
    },
    // The browser stops listening now and then: on it goes while the captions are on.
    onEnd: () => {
      if (captionListener === listener && useVoice.getState().captions) listener?.start();
    },
  });
  if (!listener) return false;
  captionListener = listener;
  listener.start();
  return true;
}

export const useVoice = create<VoiceState>()((set, get) => ({
  microphone: null,
  muted: false,
  problem: null,
  voices: {},
  volumes: {},
  speaking: {},
  captions: false,

  async join() {
    if (get().microphone) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      set({ problem: 'unsupported' });
      announce(t('rooms.voice.problems.unsupported'));
      return;
    }
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (useRoom.getState().phase !== 'live') {
        for (const track of microphone.getTracks()) track.stop();
        return;
      }
      set({ microphone, muted: false, problem: null });
      shareMicrophone(microphone);
      setVoice({ on: true, muted: false });
      const me = useRoom.getState().me;
      if (me) listening.watch(me, microphone);
      announce(t('rooms.voice.joined'));
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      const problem: VoiceProblem =
        name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'noMicrophone';
      set({ problem });
      announce(t(`rooms.voice.problems.${problem}`));
    }
  },

  setMuted(muted) {
    const { microphone } = get();
    if (!microphone) return;
    for (const track of microphone.getAudioTracks()) track.enabled = !muted;
    set({ muted });
    if (muted && get().captions) sendCaption('', true);
    setVoice({ on: true, muted });
    announce(t(muted ? 'rooms.voice.mutedNow' : 'rooms.voice.unmutedNow'));
  },

  leave() {
    const { microphone } = get();
    if (!microphone) return;
    for (const track of microphone.getTracks()) track.stop();
    shareMicrophone(null);
    setVoice({ on: false, muted: false });
    const me = useRoom.getState().me;
    if (me) listening.watch(me, null);
    set({ microphone: null, muted: false });
    if (get().captions) get().setCaptions(false);
    announce(t('rooms.voice.left'));
  },

  setVolume(person, volume) {
    set((state) => ({ volumes: { ...state.volumes, [person]: Math.min(1, Math.max(0, volume)) } }));
  },

  setCaptions(on) {
    if (!on) {
      stopCaptions();
      set({ captions: false });
      sendCaption('', true);
      return;
    }
    if (!startCaptions()) {
      announce(t('rooms.captions.unsupported'));
      return;
    }
    set({ captions: true });
    announce(t('rooms.captions.on'));
  },

  reset() {
    stopCaptions();
    const { microphone, voices } = get();
    for (const track of microphone?.getTracks() ?? []) track.stop();
    for (const id of [...Object.keys(voices), useRoom.getState().me ?? '']) {
      listening.watch(id, null);
      play(id, null);
    }
    set({
      microphone: null,
      muted: false,
      problem: null,
      voices: {},
      speaking: {},
      captions: false,
    });
  },
}));

/** The players of the others' voices (not in the page: nothing to see, and the talk goes on). */
const players = new Map<string, HTMLAudioElement>();

function play(from: string, stream: MediaStream | null): void {
  const before = players.get(from);
  if (before) {
    before.pause();
    before.srcObject = null;
    players.delete(from);
  }
  if (!stream || typeof Audio !== 'function') return;
  const audio = new Audio();
  audio.autoplay = true;
  audio.srcObject = stream;
  audio.volume = useVoice.getState().volumes[from] ?? 1;
  players.set(from, audio);
  void audio.play().catch(() => undefined);
}

// The others' voices as they come and go.
roomVoices.on((from, stream) => {
  useVoice.setState((state) => {
    const voices = { ...state.voices };
    if (stream) voices[from] = stream;
    else delete voices[from];
    return { voices };
  });
  play(from, stream);
  listening.watch(from, stream);
});

// A loudness chosen for someone is what their player plays at.
useVoice.subscribe((state, before) => {
  if (state.volumes === before.volumes) return;
  for (const [id, audio] of players) audio.volume = state.volumes[id] ?? 1;
});

// The room ended (or was left): the microphone and the captions stop.
useRoom.subscribe((state, before) => {
  if (before.phase === 'live' && state.phase !== 'live') useVoice.getState().reset();
});
