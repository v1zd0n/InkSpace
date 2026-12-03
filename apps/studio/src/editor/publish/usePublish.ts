import { announce } from '@ssb/a11y';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { PublishResult } from '../../api/client';
import { publishProject } from '../../api/projects';
import { pushAfterPublish } from '../../github/githubStore';
import { autosaver, type SaveStatus, useSaveStatus } from '../save/autosave';

export type PublishOutcome =
  | { kind: 'published'; result: PublishResult }
  /** Changes could not be saved first (offline, a conflict, an error), so nothing went online. */
  | { kind: 'unsaved'; status: SaveStatus }
  | { kind: 'failed' };

/**
 * Publishing from the editor: saves what is not saved yet, then puts the site online. Without a
 * successful save nothing is published, so visitors never get an older version than the editor
 * shows. The outcome is said in words too.
 */
export function usePublish(projectId: string) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<PublishOutcome | null>(null);

  const publish = useCallback(async (): Promise<PublishOutcome> => {
    setBusy(true);
    announce(t('editor.publishing.working'));
    let next: PublishOutcome;
    try {
      await autosaver.flush();
      const { status } = useSaveStatus.getState();
      if (status !== 'saved') {
        next = { kind: 'unsaved', status };
      } else {
        next = { kind: 'published', result: await publishProject(projectId) };
        // What went online goes to GitHub too; it never holds publishing up.
        void pushAfterPublish(projectId);
      }
    } catch {
      next = { kind: 'failed' };
    }
    setBusy(false);
    setOutcome(next);
    announce(
      next.kind === 'published'
        ? t('editor.publishing.announceDone', { url: next.result.url })
        : t('editor.publishing.announceFailed'),
    );
    return next;
  }, [projectId, t]);

  return { busy, outcome, publish, dismiss: () => setOutcome(null) };
}
