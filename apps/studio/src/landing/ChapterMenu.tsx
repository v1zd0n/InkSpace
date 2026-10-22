import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFocusWrap } from '../components/useFocusWrap';
import { chapterId, chapters, numbered } from './chapters';

/**
 * A round "Меню" button that stays on the screen, like a chip on a table: it opens the chapters
 * of the page in a native modal dialog. Focus moves in and stays inside; Escape or "Затвори"
 * close it and focus returns to the button; choosing a chapter closes it and moves focus to that
 * chapter, so a screen reader says where the reader is.
 */
export function ChapterMenu() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const targetRef = useRef<string | null>(null);
  const titleId = useId();
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('a')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      const target = targetRef.current ? document.getElementById(targetRef.current) : null;
      targetRef.current = null;
      if (target) target.focus();
      else if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="chip-menu"
        aria-haspopup="dialog"
        aria-label={t('landing.menu.label')}
        onClick={() => setOpen(true)}
      >
        {t('landing.menu.open')}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="dialog chapter-menu"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
      >
        <h2 id={titleId} className="dialog__title">
          {t('landing.menu.title')}
        </h2>
        <ol className="chapter-menu__list">
          {chapters.map((chapter, index) => (
            <li key={chapter}>
              <a
                href={`#${chapterId(chapter)}`}
                onClick={(event) => {
                  event.preventDefault();
                  targetRef.current = chapterId(chapter);
                  setOpen(false);
                }}
              >
                <span className="chapter-menu__no" aria-hidden="true">
                  {numbered(index)}
                </span>
                {t(`landing.chapters.${chapter}`)}
              </a>
            </li>
          ))}
        </ol>
        <div className="dialog__actions">
          <button type="button" className="button" onClick={() => setOpen(false)}>
            {t('landing.menu.close')}
          </button>
        </div>
      </dialog>
    </>
  );
}
