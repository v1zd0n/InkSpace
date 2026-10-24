import { announce } from '@ssb/a11y';
import { createListener, type Listener, speechRecognitionSupported } from '@ssb/voice';
import { Mic, MicOff } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PaintDialog } from './PaintDialog';

/**
 * The words the text tool writes: typed, or dictated with the browser's speech recognition (one
 * phrase at a time, added to what is there).
 */
export function TextDialog({
  open,
  onWrite,
  onClose,
}: {
  open: boolean;
  onWrite(text: string): void;
  onClose(): void;
}) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listener = useRef<Listener | null>(null);
  const inputId = useId();
  const canDictate = speechRecognitionSupported();

  useEffect(() => {
    if (!open) {
      listener.current?.abort();
      listener.current = null;
    }
  }, [open]);

  const dictate = () => {
    if (listening) {
      listener.current?.stop();
      return;
    }
    listener.current = createListener({
      language: i18n.language === 'en' ? 'en' : 'bg',
      continuous: false,
      onPhrase: (alternatives) => {
        const heard = (alternatives[0] ?? '').trim();
        if (!heard) return;
        setText((current) => (current ? `${current} ${heard}` : heard));
        announce(t('paint.text.heard', { text: heard }));
      },
      onError: () => announce(t('paint.text.dictationProblem')),
      onEnd: () => {
        setListening(false);
        inputRef.current?.focus();
      },
    });
    if (!listener.current) return;
    listener.current.start();
    setListening(true);
    announce(t('paint.text.listening'));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    onWrite(text);
    setText('');
  };

  return (
    <PaintDialog
      open={open}
      title={t('paint.text.title')}
      description={t('paint.text.intro')}
      initialFocus={inputRef}
      onClose={() => {
        setText('');
        onClose();
      }}
    >
      <form className="paint-text" onSubmit={submit}>
        <div className="field">
          <label htmlFor={inputId} className="field__label">
            {t('paint.text.label')}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            className="field__input"
            value={text}
            maxLength={120}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <div className="dialog__actions">
          {canDictate && (
            <button type="button" className="button" aria-pressed={listening} onClick={dictate}>
              {listening ? (
                <MicOff className="icon" aria-hidden="true" />
              ) : (
                <Mic className="icon" aria-hidden="true" />
              )}
              {t(listening ? 'paint.text.stop' : 'paint.text.dictate')}
            </button>
          )}
          <button
            type="button"
            className="button"
            onClick={() => {
              setText('');
              onClose();
            }}
          >
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button--primary" disabled={!text.trim()}>
            {t('paint.text.write')}
          </button>
        </div>
      </form>
    </PaintDialog>
  );
}
