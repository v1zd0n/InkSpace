import { announce } from '@ssb/a11y';
import {
  createListener,
  type Listener,
  speak,
  speechRecognitionSupported,
  type VoiceLanguage,
} from '@ssb/voice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { holdDelay, type VoiceProblem, useVoiceStore } from '../editor/voice/voiceStore';
import type { PostVoiceReply } from './postVoice';

const problemOf = (code: string): VoiceProblem =>
  code === 'not-allowed' || code === 'service-not-allowed'
    ? 'not-allowed'
    : code === 'no-speech' || code === 'network'
      ? code
      : 'other';

/**
 * Voice commands in the post editor (A25): a tap of the button (or of Alt+M) listens for one
 * phrase, holding talks until it is let go. `run` carries out what was heard; the answer is said
 * to screen readers, and aloud when "Отговаряй с глас" is on (the editor's setting).
 * `beforeListening` makes way first (dictation stops: one microphone, one listener).
 */
export function usePostVoice(
  language: VoiceLanguage,
  run: (alternatives: string[]) => Promise<PostVoiceReply & { heard: string }>,
  beforeListening: () => void,
) {
  const { t } = useTranslation();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [problem, setProblem] = useState<VoiceProblem | null>(null);
  const listener = useRef<Listener | null>(null);
  const latest = useRef({ run, beforeListening });
  useEffect(() => {
    latest.current = { run, beforeListening };
  });
  const supported = speechRecognitionSupported();

  const listen = useCallback(() => {
    latest.current.beforeListening();
    listener.current?.abort();
    // What the answer does next waits until listening has ended, whichever comes first.
    let ended = false;
    let afterwards: (() => void) | null = null;
    listener.current = createListener({
      language,
      continuous: false,
      onPhrase: (alternatives) => {
        void latest.current.run(alternatives).then((answer) => {
          setHeard(answer.heard);
          setReply(answer.text);
          if (answer.announce) announce(answer.text);
          if (answer.speak && useVoiceStore.getState().speakBack) speak(answer.text, { language });
          if (answer.after && ended) answer.after();
          else if (answer.after) afterwards = answer.after;
        });
      },
      onError: (code) => {
        const found = problemOf(code);
        setProblem(found);
        announce(t(`editor.voice.errors.${found}`));
      },
      onEnd: () => {
        ended = true;
        setListening(false);
        const next = afterwards;
        afterwards = null;
        next?.();
      },
    });
    if (!listener.current) return;
    setProblem(null);
    setListening(true);
    listener.current.start();
    announce(t('blog.voice.listening'));
  }, [language, t]);

  /** Stops listening; what is being said still counts. */
  const stop = useCallback(() => listener.current?.stop(), []);

  // Hold Alt+M to talk; a quick press listens for one phrase. M by its place on the keyboard,
  // so it works with the Bulgarian layout too.
  useEffect(() => {
    if (!supported) return;
    let pressedAt = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || !event.altKey || event.repeat) return;
      event.preventDefault();
      pressedAt = Date.now();
      listen();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || pressedAt === 0) return;
      if (Date.now() - pressedAt >= holdDelay) stop();
      pressedAt = 0;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [supported, listen, stop]);

  useEffect(() => () => listener.current?.abort(), []);

  return { supported, listening, heard, reply, problem, listen, stop };
}
