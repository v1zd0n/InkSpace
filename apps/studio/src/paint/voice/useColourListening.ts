import { announce } from '@ssb/a11y';
import { createListener, type Listener, speechRecognitionSupported } from '@ssb/voice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { colourFromGuesses } from './colourWords';

/** A colour said twice this soon (while it is said, then when it is finished) counts once. */
const repeatPause = 1500;

/**
 * Listens only for colours while painting: a colour said in Bulgarian or English, alone or in a
 * sentence, becomes the brush's colour at once (already while it is being said). It never goes
 * to the assistant and never opens its microphone. It keeps listening until it is turned off:
 * the browser ends a recognition after a pause, so it starts a new one.
 */
export function useColourListening(onColour: (colour: string) => void) {
  const { t } = useTranslation();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const listener = useRef<Listener | null>(null);
  const wanted = useRef(false);
  const last = useRef({ colour: '', at: -Infinity });
  const onColourRef = useRef(onColour);
  useEffect(() => {
    onColourRef.current = onColour;
  });
  const supported = speechRecognitionSupported();

  const takeColour = useCallback((guesses: string[]) => {
    const colour = colourFromGuesses(guesses);
    if (!colour) return false;
    const now = performance.now();
    if (colour === last.current.colour && now - last.current.at < repeatPause) return true;
    last.current = { colour, at: now };
    onColourRef.current(colour);
    return true;
  }, []);

  const start = useCallback(() => {
    const next = createListener({
      language: 'bg',
      continuous: true,
      onInterim: (text) => {
        setHeard(text);
        takeColour([text]);
      },
      onPhrase: (guesses) => {
        setHeard(guesses[0] ?? '');
        if (!takeColour(guesses))
          announce(t('paint.live.colours.notAColour', { said: guesses[0] ?? '' }));
      },
      onError: (code) => {
        if (code !== 'not-allowed' && code !== 'service-not-allowed') return;
        wanted.current = false;
        setListening(false);
        announce(t('paint.live.colours.denied'));
      },
      onEnd: () => {
        // The browser stopped after a pause: listen again while it is wanted.
        if (wanted.current) {
          try {
            listener.current?.start();
          } catch {
            // Already starting again.
          }
        }
      },
    });
    if (!next) return;
    listener.current = next;
    wanted.current = true;
    last.current = { colour: '', at: -Infinity };
    try {
      next.start();
    } catch {
      // Started already.
    }
    setListening(true);
    announce(t('paint.live.colours.started'));
  }, [t, takeColour]);

  const stop = useCallback(() => {
    wanted.current = false;
    listener.current?.abort();
    listener.current = null;
    setListening(false);
    setHeard('');
    announce(t('paint.live.colours.stopped'));
  }, [t]);

  // Leaving the paint mode stops listening.
  useEffect(
    () => () => {
      wanted.current = false;
      listener.current?.abort();
    },
    [],
  );

  const toggle = useCallback(() => (wanted.current ? stop() : start()), [start, stop]);

  return { supported, listening, heard, toggle };
}
