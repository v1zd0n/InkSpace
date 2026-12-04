import { type Listener, type ListenerOptions, speechTags, type VoiceLanguage } from '@ssb/voice';

import { apiUrl } from '../../api/client';

type Sdk = typeof import('microsoft-cognitiveservices-speech-sdk');
interface Credentials {
  token: string;
  region: string;
  expiresAt: number;
}
let credentials: Credentials | undefined;
let loading: Promise<Credentials | null> | undefined;
let retryAt = 0;
const sdk = () => import('microsoft-cognitiveservices-speech-sdk');

async function speechCredentials(): Promise<Credentials | null> {
  if (credentials && credentials.expiresAt > Date.now() + 15_000) return credentials;
  if (Date.now() < retryAt) return null;
  loading ??= fetch(apiUrl('/speech/token'), {
    method: 'POST',
    credentials: 'include',
    signal: AbortSignal.timeout(9_000),
  })
    .then(async (response) => (response.ok ? ((await response.json()) as Credentials) : null))
    .then((result) => {
      credentials = result ?? undefined;
      return result;
    })
    .catch(() => null)
    .then((result) => {
      if (!result) retryAt = Date.now() + 30_000;
      return result;
    })
    .finally(() => {
      loading = undefined;
    });
  return loading;
}

export async function cloudSpeechAvailable() {
  return Boolean(navigator.mediaDevices && (await speechCredentials()));
}

const configuration = (engine: Sdk, auth: Credentials, language: VoiceLanguage) => {
  const config = engine.SpeechConfig.fromAuthorizationToken(auth.token, auth.region);
  config.speechRecognitionLanguage = speechTags[language];
  config.speechSynthesisVoiceName = language === 'bg' ? 'bg-BG-BorislavNeural' : 'en-US-GuyNeural';
  return config;
};

export function createCloudListener(options: ListenerOptions): Listener {
  let cancel = () => {};
  let stopped = false;
  return {
    start: () => {
      void speechCredentials()
        .then(async (auth) => {
          if (!auth) throw new Error('Speech credentials are unavailable');
          const engine = await sdk();
          if (stopped) return;
          const audio = engine.AudioConfig.fromDefaultMicrophoneInput();
          const recognizer = new engine.SpeechRecognizer(
            configuration(engine, auth, options.language),
            audio,
          );
          const failed = (code: string) => {
            if (stopped) return;
            options.onError?.(code);
            options.onEnd?.();
          };
          recognizer.recognizing = (_source, event) => {
            if (!stopped) options.onInterim?.(event.result.text);
          };
          recognizer.recognized = (_source, event) => {
            if (
              !stopped &&
              event.result.reason === engine.ResultReason.RecognizedSpeech &&
              event.result.text.trim()
            ) {
              options.onPhrase([event.result.text]);
            }
          };
          recognizer.canceled = (_source, event) => {
            if (event.reason === engine.CancellationReason.Error) {
              failed(
                /permission|microphone|notallowed/i.test(event.errorDetails)
                  ? 'not-allowed'
                  : 'network',
              );
            }
          };
          recognizer.sessionStopped = () => {
            if (!stopped) options.onEnd?.();
          };
          const refresh = setInterval(() => {
            void speechCredentials().then((fresh) => {
              if (!stopped && fresh) recognizer.authorizationToken = fresh.token;
              else if (!stopped) failed('network');
            });
          }, 60_000);
          cancel = () => {
            clearInterval(refresh);
            recognizer.close();
            audio.close();
          };
          recognizer.startContinuousRecognitionAsync(undefined, (error) =>
            failed(/permission|microphone|notallowed/i.test(error) ? 'not-allowed' : 'network'),
          );
        })
        .catch(() => {
          if (!stopped) {
            options.onError?.('network');
            options.onEnd?.();
          }
        });
    },
    stop: () => {
      stopped = true;
      cancel();
    },
    abort: () => {
      stopped = true;
      cancel();
    },
  };
}

export function speakInCloud(
  text: string,
  language: VoiceLanguage,
  settled: (ok: boolean) => void,
) {
  let stopped = false;
  let release = () => {};
  const finish = (ok: boolean) => {
    if (stopped) return;
    stopped = true;
    release();
    settled(ok);
  };
  void speechCredentials()
    .then(async (auth) => {
      if (!auth) throw new Error('Speech credentials are unavailable');
      const engine = await sdk();
      if (stopped) return;
      const player = new engine.SpeakerAudioDestination();
      player.onAudioEnd = () => finish(true);
      const synth = new engine.SpeechSynthesizer(
        configuration(engine, auth, language),
        engine.AudioConfig.fromSpeakerOutput(player),
      );
      const timer = setTimeout(() => finish(false), Math.max(12_000, text.length * 120));
      release = () => {
        clearTimeout(timer);
        player.pause();
        synth.close();
      };
      synth.speakTextAsync(
        text,
        (result) => {
          if (result.reason !== engine.ResultReason.SynthesizingAudioCompleted) finish(false);
        },
        () => finish(false),
      );
    })
    .catch(() => finish(false));
  return () => {
    stopped = true;
    release();
  };
}
