import { announce } from '@ssb/a11y';
import {
  CloudAlert,
  CloudCheck,
  CloudOff,
  CloudUpload,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { autosaver, type SaveStatus, useSaveStatus } from './autosave';

const icons: Record<SaveStatus, LucideIcon> = {
  saved: CloudCheck,
  saving: LoaderCircle,
  unsaved: CloudUpload,
  offline: CloudOff,
  conflict: CloudAlert,
  error: CloudAlert,
};

/**
 * How long ago something was saved, in words of the language: "току-що" under a minute, then
 * "преди 2 минути", "преди 1 час"… (null before the first save).
 */
export function savedAgo(savedAt: number | null, now: number, language: string): string | null {
  if (savedAt === null) return null;
  const seconds = Math.max(0, Math.round((now - savedAt) / 1000));
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  if (seconds < 60) return format.format(0, 'second');
  if (seconds < 3600) return format.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86_400) return format.format(-Math.floor(seconds / 3600), 'hour');
  return format.format(-Math.floor(seconds / 86_400), 'day');
}

/** The time now, again every half minute (for "преди 2 минути"). */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * Whether the page is saved: a short word with its sign (a cloud with a tick, a turning circle, a
 * cloud with an arrow, a crossed cloud), when it was last saved, and a button to save now – or to
 * try again – when there is something to save. The whole sentence is the hint of the badge;
 * problems are also said to screen readers (`useAutosave`).
 */
export function SaveStatusText() {
  const { t, i18n } = useTranslation();
  const status = useSaveStatus((state) => state.status);
  const savedAt = useSaveStatus((state) => state.savedAt);
  const now = useNow();
  const Icon = icons[status];
  const when = status === 'saved' ? savedAgo(savedAt, now, i18n.language) : null;
  const action = status === 'unsaved' ? 'now' : status === 'error' ? 'retry' : null;

  return (
    <div className="save-status" data-status={status} title={t(`editor.save.${status}`)}>
      <Icon className="icon save-status__icon" aria-hidden="true" />
      <p className="save-status__text">
        <span className="save-status__label">{t(`editor.save.short.${status}`)}</span>
        {when && <span className="save-status__when"> · {when}</span>}
      </p>
      {action && (
        <button
          type="button"
          className="save-status__action"
          onClick={() => void autosaver.flush()}
        >
          {t(`editor.save.${action}`)}
        </button>
      )}
    </div>
  );
}

const problems: ReadonlySet<SaveStatus> = new Set(['offline', 'conflict', 'error']);

/**
 * Starts autosave while the editor is open. Screen readers hear when saving runs into a problem
 * and when it recovers, not every "Saved" after each pause.
 */
export function useAutosave() {
  const { t } = useTranslation();

  useEffect(() => {
    autosaver.start();
    return () => {
      // Leaving the editor: save what is left (or keep it offline) on the way out.
      void autosaver.flush();
      autosaver.stop();
    };
  }, []);

  useEffect(
    () =>
      useSaveStatus.subscribe(({ status }, previous) => {
        if (status === previous.status) return;
        if (problems.has(status)) {
          announce(t(`editor.save.${status}`), {
            politeness: status === 'conflict' ? 'assertive' : 'polite',
          });
        } else if (status === 'saved' && problems.has(previous.status)) {
          announce(t('editor.save.backOnline'));
        }
      }),
    [t],
  );
}
