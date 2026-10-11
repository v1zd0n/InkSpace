import { announce } from '@ssb/a11y';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { autosaver, useSaveStatus } from './autosave';

/**
 * Shown when the page or the site changed elsewhere (another tab, another person) while this
 * editor had unsaved changes. People choose: put their changes on top of the new version, or
 * drop them and continue from the new version (after a confirmation).
 */
export function ConflictNotice() {
  const { t } = useTranslation();
  const conflicts = useSaveStatus((state) => state.conflicts);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (conflicts.length === 0) return null;

  const resolve = async (choice: 'keep' | 'discard') => {
    setBusy(true);
    const done = await autosaver.resolveConflict(choice);
    setBusy(false);
    setFailed(!done);
    announce(
      t(
        done
          ? choice === 'keep'
            ? 'editor.conflict.kept'
            : 'editor.conflict.discarded'
          : 'editor.conflict.cannotKeep',
      ),
      { politeness: done ? 'polite' : 'assertive' },
    );
  };

  return (
    <section className="conflict" aria-labelledby={titleId}>
      <h2 id={titleId} className="conflict__title">
        {t('editor.conflict.title')}
      </h2>
      <p className="conflict__text">
        {t(conflicts.includes('page') ? 'editor.conflict.textPage' : 'editor.conflict.textSite')}
      </p>
      {failed && <p className="conflict__problem">{t('editor.conflict.cannotKeep')}</p>}
      <div className="conflict__actions">
        <button
          type="button"
          className="button button--primary"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) void resolve('keep');
          }}
        >
          {t('editor.conflict.keep')}
        </button>
        <button
          type="button"
          className="button"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) setConfirming(true);
          }}
        >
          {t('editor.conflict.discard')}
        </button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('editor.conflict.confirmTitle')}
        description={t('editor.conflict.confirmText')}
        confirmLabel={t('editor.conflict.discard')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirming(false);
          void resolve('discard');
        }}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
