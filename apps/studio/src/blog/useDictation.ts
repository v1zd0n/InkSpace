import { announce } from '@ssb/a11y';
import { createListener, type Listener, speechRecognitionSupported } from '@ssb/voice';
import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dictate, type DictationLanguage } from './text';

/** Saying one of these ends the dictation; it is not written. */
const stopPhrases: Record<DictationLanguage, readonly string[]> = {
  bg: ['спри диктовката', 'край на диктовката'],
  en: ['stop dictation', 'end dictation'],
};

export function isStopPhrase(heard: string, language: DictationLanguage): boolean {
  const words = heard
    .trim()
    .toLowerCase()
    .replace(/[.!?,]/g, '')
    .replace(/\s+/g, ' ');
  return stopPhrases[language].includes(words);
}

/**
 * Writes a dictated phrase where the cursor is, with the punctuation said aloud, a capital after
 * the end of a sentence, line breaks and new paragraphs; a space before and after it where the
 * text around needs one. Returns the words written.
 */
export function writeDictation(editor: Editor, heard: string, language: DictationLanguage): string {
  const { state } = editor;
  const { $from, from, to } = state.selection;
  const before = state.doc.textBetween(Math.max($from.start(), from - 200), from, ' ', ' ');
  const after = state.doc.textBetween(to, Math.min(state.selection.$to.end(), to + 1), ' ', ' ');
  const atStart = $from.parentOffset === 0;
  const sentenceStart = atStart || before.trim() === '' || /[.!?…]["“”»]?\s*$/.test(before);
  const { pieces } = dictate(heard, language, sentenceStart);
  const last = pieces.length - 1;
  let chain = editor.chain().focus();
  let written = '';
  pieces.forEach((piece, index) => {
    if (piece.kind === 'text') {
      const spaceBefore =
        index === 0 &&
        !atStart &&
        before.length > 0 &&
        !/\s$/.test(before) &&
        !/^[,.;:?!“”]/.test(piece.text);
      // Words dictated in front of a word are kept apart from it.
      const spaceAfter = index === last && /^[\p{L}\p{N}„(]/u.test(after);
      const text = `${spaceBefore ? ' ' : ''}${piece.text}${spaceAfter ? ' ' : ''}`;
      chain = chain.insertContent({ type: 'text', text });
      written += text;
    } else if (piece.kind === 'line') {
      chain = chain.setHardBreak();
    } else {
      chain = chain.splitBlock();
    }
  });
  chain.run();
  return written.trim();
}

export type DictationProblem = 'not-allowed' | 'no-speech' | 'network' | 'other';

/**
 * Dictation into the post (A25): the browser's speech recognition, listening on until it is
 * stopped (or "спри диктовката" is said), writing each phrase at the cursor and saying it to
 * screen readers. While a phrase is being said, its words so far are shown (`interim`).
 */
export function useDictation(editor: Editor | null, language: DictationLanguage) {
  const { t } = useTranslation();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const listener = useRef<Listener | null>(null);
  const wanted = useRef(false);
  const supported = speechRecognitionSupported();

  const stop = useCallback(() => {
    wanted.current = false;
    listener.current?.stop();
    setListening(false);
    setInterim('');
    announce(t('blog.dictation.stopped'));
  }, [t]);

  const start = useCallback(() => {
    if (!editor) return;
    wanted.current = true;
    const begin = () => {
      listener.current?.abort();
      listener.current = createListener({
        language,
        continuous: true,
        onInterim: setInterim,
        onPhrase: (alternatives) => {
          const heard = alternatives[0] ?? '';
          setInterim('');
          if (isStopPhrase(heard, language)) {
            stop();
            return;
          }
          const written = writeDictation(editor, heard, language);
          if (written) announce(t('blog.dictation.wrote', { text: written }));
        },
        onError: (code) => {
          const found: DictationProblem =
            code === 'not-allowed' || code === 'service-not-allowed'
              ? 'not-allowed'
              : code === 'no-speech'
                ? 'no-speech'
                : code === 'network'
                  ? 'network'
                  : 'other';
          // Silence is no reason to stop; anything else is.
          if (found !== 'no-speech') wanted.current = false;
          setProblem(found);
          announce(t(`blog.dictation.problems.${found}`));
        },
        onEnd: () => {
          // Browsers end a long session by themselves; dictation goes on until it is stopped.
          if (wanted.current) begin();
          else setListening(false);
        },
      });
      listener.current?.start();
    };
    begin();
    setProblem(null);
    setListening(true);
    announce(t('blog.dictation.started'));
  }, [editor, language, stop, t]);

  useEffect(
    () => () => {
      wanted.current = false;
      listener.current?.abort();
    },
    [],
  );

  return { supported, listening, interim, problem, start, stop };
}
