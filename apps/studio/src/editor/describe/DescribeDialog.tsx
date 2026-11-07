import { announce, type DescribeLevel, naturalDescription } from '@ssb/a11y';
import type { VoiceLanguage } from '@ssb/voice';
import { BookOpenText, Copy, Square, Volume2 } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { rewriteDescription } from '../../api/describe';
import { useFocusWrap } from '../../components/useFocusWrap';
import { useOnline } from '../../utils/useOnline';
import { useEditorStore } from '../editorStore';
import { describePageSentences } from './describePage';
import { Notebook } from './Notebook';
import { useDescribeStore } from './describeStore';
import { readAloud, stopReading, useReadAloud } from './readAloud';
import { DrawnIcon } from '../../art/DrawnIcon';

const levels = ['summary', 'detailed'] as const satisfies readonly DescribeLevel[];

/** The AI rewrite of one description: its paragraphs, or null when it failed. */
type Rewrite = { paragraphs: string[] } | null;

const paragraphsOf = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/**
 * Alt+O anywhere in the editor opens the description ("О" for "Опиши"). O by its place on the
 * keyboard, so it works with the Bulgarian layout too.
 */
export function useDescribeShortcut() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyO' || !event.altKey || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      useDescribeStore.getState().show();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** The top bar button that opens the description. */
export function DescribeButton() {
  const { t } = useTranslation();
  const show = useDescribeStore((state) => state.show);
  return (
    <button
      type="button"
      className="button button--ghost button--icon"
      aria-haspopup="dialog"
      aria-keyshortcuts="Alt+O"
      title={t('editor.describe.dialog.openTitle')}
      onClick={show}
    >
      <DrawnIcon name="editor-describe" icon={BookOpenText} />
      <span className="visually-hidden">{t('editor.describe.dialog.open')}</span>
    </button>
  );
}

/**
 * "Опиши страницата" (A24), a notebook (`Notebook`) whose first page is the page in plain words, short or part by part, made in the browser
 * without AI. It can be read aloud with the system's voice, copied, and – when people turn it on
 * and there is a connection – rewritten by AI in more natural words; the plain description stays
 * when the AI does not answer. The pages after it explain how the editor is used. A native modal
 * dialog: focus moves in, stays inside, Escape closes
 * it and focus returns to where it was.
 */
export function DescribeDialog({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const open = useDescribeStore((state) => state.open);
  const level = useDescribeStore((state) => state.level);
  const natural = useDescribeStore((state) => state.natural);
  const readOnOpen = useDescribeStore((state) => state.readOnOpen);
  const close = useDescribeStore((state) => state.close);
  const choose = useDescribeStore((state) => state.choose);
  const page = useEditorStore((state) => state.page);
  const speaking = useReadAloud((state) => state.speaking);
  const noVoice = useReadAloud((state) => state.noVoice);
  const online = useOnline();
  const language: VoiceLanguage = i18n.language === 'en' ? 'en' : 'bg';

  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  /** Read the rewrite aloud as soon as it comes (people were listening when they asked for it). */
  const readWhenReady = useRef(false);
  const titleId = useId();
  const textId = useId();
  const statusId = useId();
  const levelName = useId();
  const naturalId = useId();
  const naturalHelpId = useId();
  const readOnOpenId = useId();
  const [rewrites, setRewrites] = useState<ReadonlyMap<string, Rewrite>>(() => new Map());
  const [copied, setCopied] = useState<'copied' | 'copyFailed' | null>(null);
  useFocusWrap(dialogRef, open);

  // Only while open: the editor re-renders on every change, and the dialog is closed most of the time.
  const plain = useMemo(
    () => (open && page ? describePageSentences(page, language, t, level) : null),
    [open, page, language, t, level],
  );
  const plainText = plain ? [...plain.summary, ...plain.parts].join(' ') : '';
  const rewrite = natural ? rewrites.get(plainText) : undefined;
  const waiting = natural && online && plainText !== '' && !rewrites.has(plainText);
  const paragraphs = rewrite
    ? rewrite.paragraphs
    : plain
      ? [plain.summary.join(' '), ...plain.parts]
      : [t('editor.describe.dialog.noPage')];
  const shownText = paragraphs.join(' ');
  const status = !natural
    ? null
    : waiting
      ? t('editor.describe.dialog.rewriting')
      : rewrite
        ? t('editor.describe.dialog.rewritten')
        : rewrite === null
          ? t('editor.describe.dialog.rewriteFailed')
          : t('editor.describe.dialog.offline');

  // The rewrite of the description on screen, once per text.
  useEffect(() => {
    if (!open || !waiting) return;
    const controller = new AbortController();
    const text = plainText;
    void naturalDescription(text, (value) =>
      rewriteDescription(projectId, { text: value, language, level }, controller.signal),
    ).then((result) => {
      if (controller.signal.aborted) return;
      const rewritten = result.rewritten ? paragraphsOf(result.text) : null;
      setRewrites((previous) =>
        new Map(previous).set(text, rewritten && { paragraphs: rewritten }),
      );
      const message = rewritten
        ? rewritten.join(' ')
        : `${t('editor.describe.dialog.rewriteFailed')} ${text}`;
      if (readWhenReady.current) {
        readWhenReady.current = false;
        readAloud(message, language);
      } else {
        announce(message);
      }
    });
    return () => controller.abort();
  }, [open, waiting, plainText, projectId, language, level, t]);

  const onOpen = useEffectEvent(() => {
    if (!readOnOpen) return;
    if (waiting) readWhenReady.current = true;
    else readAloud(shownText, language);
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
      onOpen();
    } else if (!open && dialog.open) {
      readWhenReady.current = false;
      stopReading();
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  useEffect(() => () => stopReading(), []);

  /** Says a description that just changed: aloud when people were listening, else to screen readers. */
  const sayChanged = (text: string) => {
    if (useReadAloud.getState().speaking) readAloud(text, language);
    else announce(text);
  };

  /** The rewrite is on its way: say so, and keep reading aloud when it comes if people listen. */
  const waitForRewrite = () => {
    readWhenReady.current = useReadAloud.getState().speaking;
    stopReading();
    announce(t('editor.describe.dialog.rewriting'));
  };

  const changeLevel = (next: DescribeLevel) => {
    choose({ level: next });
    setCopied(null);
    if (!page) return;
    const sentences = describePageSentences(page, language, t, next);
    const text = [...sentences.summary, ...sentences.parts].join(' ');
    const known = natural ? rewrites.get(text) : undefined;
    if (natural && online && known === undefined) return waitForRewrite();
    sayChanged(known ? known.paragraphs.join(' ') : text);
  };

  const changeNatural = (on: boolean) => {
    choose({ natural: on });
    setCopied(null);
    const known = rewrites.get(plainText);
    if (!on) {
      if (known) sayChanged(plainText);
      return;
    }
    if (known) return sayChanged(known.paragraphs.join(' '));
    if (known === null) return announce(t('editor.describe.dialog.rewriteFailed'));
    if (!online) return announce(t('editor.describe.dialog.offline'));
    waitForRewrite();
  };

  const toggleReading = () => {
    if (speaking) {
      readWhenReady.current = false;
      stopReading();
      return;
    }
    if (!readAloud(shownText, language)) announce(t('editor.describe.dialog.noVoice'));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(paragraphs.join('\n\n'));
      setCopied('copied');
      announce(t('editor.describe.dialog.copied'));
    } catch {
      setCopied('copyFailed');
      announce(t('editor.describe.dialog.copyFailed'));
    }
  };

  // Screen readers read the description when the dialog opens, unless the system's voice will.
  const describedBy = readOnOpen ? undefined : waiting ? statusId : textId;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      className="dialog describe-dialog"
      onCancel={(event) => {
        // Escape: close through the store, so focus goes back the same way as with "Затвори".
        event.preventDefault();
        close();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t('editor.describe.dialog.title')}
      </h2>
      {/* Only while open: it starts on its first page – the page in words – every time. */}
      {open && (
        <Notebook
          description={
            <>
              <div className="describe-dialog__bar">
                <fieldset className="segmented">
                  <legend className="visually-hidden">{t('editor.describe.dialog.level')}</legend>
                  {levels.map((option) => (
                    <label key={option} className="segmented__option">
                      <input
                        type="radio"
                        name={levelName}
                        value={option}
                        checked={level === option}
                        onChange={() => changeLevel(option)}
                        className="segmented__input"
                      />
                      <span className="segmented__label">
                        {t(`editor.describe.dialog.${option}`)}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="describe-dialog__tools">
                  <button type="button" className="button" onClick={toggleReading}>
                    {speaking ? (
                      <Square className="icon" aria-hidden="true" />
                    ) : (
                      <DrawnIcon name="editor-read-aloud" icon={Volume2} />
                    )}
                    {t(
                      speaking
                        ? 'editor.describe.dialog.stopReading'
                        : 'editor.describe.dialog.readAloud',
                    )}
                  </button>
                  <button type="button" className="button" onClick={() => void copy()}>
                    <Copy className="icon" aria-hidden="true" />
                    {t('editor.describe.dialog.copy')}
                  </button>
                </div>
              </div>
              {(noVoice || copied) && (
                <p className="describe-dialog__note">
                  {noVoice ? t('editor.describe.dialog.noVoice') : null}
                  {noVoice && copied ? ' ' : null}
                  {copied ? t(`editor.describe.dialog.${copied}`) : null}
                </p>
              )}
              <div id={textId} className="describe-dialog__text" lang={language}>
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              {status && (
                <p id={statusId} className="describe-dialog__status">
                  {status}
                </p>
              )}
              <div className="describe-dialog__options">
                <div className="field__switch">
                  <input
                    id={naturalId}
                    type="checkbox"
                    role="switch"
                    className="field__switch-input"
                    checked={natural}
                    aria-describedby={naturalHelpId}
                    onChange={(event) => changeNatural(event.target.checked)}
                  />
                  <label htmlFor={naturalId} className="field__label">
                    {t('editor.describe.dialog.natural')}
                  </label>
                </div>
                <p id={naturalHelpId} className="describe-dialog__help">
                  {t('editor.describe.dialog.naturalHelp')}
                </p>
                <div className="field__switch">
                  <input
                    id={readOnOpenId}
                    type="checkbox"
                    role="switch"
                    className="field__switch-input"
                    checked={readOnOpen}
                    onChange={(event) => choose({ readOnOpen: event.target.checked })}
                  />
                  <label htmlFor={readOnOpenId} className="field__label">
                    {t('editor.describe.dialog.readOnOpen')}
                  </label>
                </div>
              </div>
            </>
          }
        />
      )}
      <div className="dialog__actions">
        <button type="button" className="button button--primary" onClick={close}>
          {t('editor.describe.dialog.close')}
        </button>
      </div>
    </dialog>
  );
}
