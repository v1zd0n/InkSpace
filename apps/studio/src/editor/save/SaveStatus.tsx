import { announce } from '@ssb/a11y';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { autosaver, type SaveStatus, useSaveStatus } from './autosave';

/** Whether the page is saved, in words (with a sign that is decoration only). */
export function SaveStatusText() {
  const { t } = useTranslation();
  const status = useSaveStatus((state) => state.status);
  return (
    <p className="save-status" data-status={status}>
      {t(`editor.save.${status}`)}
    </p>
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
