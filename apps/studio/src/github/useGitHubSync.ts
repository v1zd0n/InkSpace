import { announce } from '@ssb/a11y';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useSaveStatus } from '../editor/save/autosave';
import { flushPush, loadGitHub, schedulePush, useGitHub } from './githubStore';

/** Changes of an earlier visit that were not sent wait only a moment (ms). */
const catchUpDelay = 5000;

/**
 * While the editor is open, saved changes go to the site's GitHub repository after a pause
 * ("auto"): also when the tab is hidden or the editor is left, and changes of an earlier visit
 * that were not sent. Failures are announced, not each success.
 */
export function useGitHubSync(projectId: string, updatedAt: string): void {
  const { t } = useTranslation();
  // Only the time of the last change when the editor opened matters.
  const changedAt = useRef(Date.parse(updatedAt));

  useEffect(() => {
    let current = true;
    void loadGitHub(projectId).then(() => {
      const { repository } = useGitHub.getState();
      if (!current || repository?.push !== 'auto') return;
      if (changedAt.current > Date.parse(repository.pushedAt)) {
        schedulePush(projectId, catchUpDelay);
      }
    });
    const stopSaves = useSaveStatus.subscribe((now, before) => {
      const saved = now.status === 'saved' && now.savedAt !== before.savedAt;
      if (saved && useGitHub.getState().repository?.push === 'auto') schedulePush(projectId);
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushPush(projectId);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      current = false;
      stopSaves();
      document.removeEventListener('visibilitychange', onHide);
      flushPush(projectId);
    };
  }, [projectId]);

  useEffect(() => {
    // The same trouble is said once, not after every pause.
    let said = '';
    return useGitHub.subscribe((now, before) => {
      if (now.state === before.state) return;
      if (now.state === 'idle') said = '';
      const text =
        now.state === 'unsent'
          ? t('manage.github.unsent')
          : now.state === 'failed' && now.problem
            ? t(`manage.github.errors.${now.problem}`)
            : '';
      if (text && text !== said) announce(text);
      if (text) said = text;
    });
  }, [t]);
}
