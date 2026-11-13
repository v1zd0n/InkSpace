import { Keyboard } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFocusWrap } from '../components/useFocusWrap';
import { asksForShortcuts, shortcutGroups, shortcutsOf } from './shortcuts';
import { useTour } from './tour/tourSteps';

/**
 * "Клавишни комбинации": every key of the editor in one list, by where it works. It opens with
 * `?` anywhere in the editor (not while typing) or its button in the top bar. A native modal
 * dialog: focus moves in, stays inside, Escape closes it and focus goes back.
 */
export function ShortcutsButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  useFocusWrap(dialogRef, open);

  // `?` anywhere in the editor opens the list.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!asksForShortcuts(event) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      closeRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="button button--ghost button--icon"
        aria-haspopup="dialog"
        aria-keyshortcuts="?"
        title={t('editor.shortcuts.button')}
        onClick={() => setOpen(true)}
      >
        <Keyboard className="icon" aria-hidden="true" />
        <span className="visually-hidden">{t('editor.shortcuts.button')}</span>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="dialog shortcuts-dialog"
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
      >
        <h2 id={titleId} className="dialog__title">
          {t('editor.shortcuts.title')}
        </h2>
        <p className="shortcuts-dialog__intro">{t('editor.shortcuts.intro')}</p>
        <div className="shortcuts-dialog__groups">
          {shortcutGroups.map((group) => (
            <table key={group} className="shortcuts-dialog__table">
              <caption>{t(`editor.shortcuts.groups.${group}`)}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('editor.notebook.keysPress')}</th>
                  <th scope="col">{t('editor.notebook.keysDo')}</th>
                </tr>
              </thead>
              <tbody>
                {shortcutsOf(group).map((id) => (
                  <tr key={id}>
                    <th scope="row">
                      <kbd>{t(`editor.notebook.keys.${id}.keys`)}</kbd>
                    </th>
                    <td>{t(`editor.notebook.keys.${id}.does`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
        <div className="dialog__actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              setOpen(false);
              useTour.getState().start();
            }}
          >
            {t('editor.tour.again')}
          </button>
          <button
            ref={closeRef}
            type="button"
            className="button button--primary"
            onClick={() => setOpen(false)}
          >
            {t('editor.shortcuts.close')}
          </button>
        </div>
      </dialog>
    </>
  );
}
