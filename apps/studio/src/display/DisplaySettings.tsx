import { announce } from '@ssb/a11y';
import { Accessibility } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useFocusWrap } from '../components/useFocusWrap';
import { paths } from '../paths';
import { useMediaQuery } from '../utils/useMediaQuery';
import { systemQueries, useDisplayStore } from './displayStore';
import { type DisplayMode, displayModes } from './preferences';
import { DrawnIcon } from '../art/DrawnIcon';

/** One mode as a switch with its name, what it does and, if the system forces it, why. */
function ModeSwitch({ mode }: { mode: DisplayMode }) {
  const { t } = useTranslation();
  const id = useId();
  const chosen = useDisplayStore((state) => state.preferences[mode]);
  const change = useDisplayStore((state) => state.change);
  const query = mode in systemQueries ? systemQueries[mode as keyof typeof systemQueries] : null;
  const forcedBySystem = useMediaQuery(query ?? 'not all') && query !== null;
  const name = t(`display.modes.${mode}.name`);

  return (
    <li className="display-mode">
      <div className="field__switch">
        <input
          id={id}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={chosen || forcedBySystem}
          disabled={forcedBySystem}
          aria-describedby={`${id}-text${forcedBySystem ? ` ${id}-system` : ''}`}
          onChange={(event) => {
            change({ [mode]: event.target.checked });
            announce(t(event.target.checked ? 'display.turnedOn' : 'display.turnedOff', { name }));
          }}
        />
        <label htmlFor={id} className="field__label">
          {name}
        </label>
      </div>
      <p id={`${id}-text`} className="display-mode__text">
        {t(`display.modes.${mode}.description`)}
      </p>
      {forcedBySystem && (
        <p id={`${id}-system`} className="display-mode__system">
          {t('display.system')}
        </p>
      )}
    </li>
  );
}

/**
 * The accessibility settings (A19): large targets, high contrast, a readable font, no motion and
 * plain language. A native modal dialog: focus moves in, stays inside, Escape closes it and focus
 * returns to the button that opened it.
 */
export function DisplaySettingsDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const introId = useId();
  const reset = useDisplayStore((state) => state.reset);
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('input')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={introId}
      className="dialog display-dialog"
      onCancel={(event) => {
        // Escape: close through React state, so focus goes back the same way as with "Готово".
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t('display.title')}
      </h2>
      <p id={introId}>{t('display.intro')}</p>
      <ul className="display-modes">
        {displayModes.map((mode) => (
          <ModeSwitch key={mode} mode={mode} />
        ))}
      </ul>
      <p className="display-dialog__statement">
        <Link to={paths.accessibility} onClick={onClose}>
          {t('statement.link')}
        </Link>
      </p>
      <div className="dialog__actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            reset();
            announce(t('display.resetDone'));
          }}
        >
          {t('display.reset')}
        </button>
        <button type="button" className="button button--primary" onClick={onClose}>
          {t('display.done')}
        </button>
      </div>
    </dialog>
  );
}

/** The button that opens the accessibility settings; `compact` keeps only the icon visible. */
export function DisplaySettingsButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`button button--ghost display-button${compact ? ' button--icon' : ''}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <DrawnIcon name="editor-accessibility" icon={Accessibility} />
        <span className={compact ? 'visually-hidden' : 'display-button__text'}>
          {t('display.open')}
        </span>
      </button>
      <DisplaySettingsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
