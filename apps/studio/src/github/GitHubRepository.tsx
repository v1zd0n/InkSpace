import { announce } from '@ssb/a11y';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { PanelPart } from '../manage/parts';
import { githubConnectUrl } from '../supabase/github';
import { loadGitHub, useGitHub } from './githubStore';
import { LinkedRepository } from './LinkedRepository';
import { NewRepository } from './NewRepository';
import type { GitHubProblem } from './problems';

interface PartProps {
  projectId: string;
  projectName: string;
  /** Where the browser goes to GitHub (injected in tests). */
  go?: (url: string) => void;
}

/** "GitHub репо" as a part of Publishing. */
export function GitHubRepositoryPart(props: PartProps) {
  const { t } = useTranslation();
  useEffect(() => {
    void loadGitHub(props.projectId);
  }, [props.projectId]);
  return (
    <PanelPart title={t('manage.github.title')}>
      <GitHubRepository {...props} />
    </PanelPart>
  );
}

/**
 * The site's GitHub repository: a new one, made with one button (its name from the project, a
 * licence, a README, GitHub Pages if wanted), or the one there is. Without GitHub's permission
 * "Свържи GitHub" asks for it first, also for accounts that sign in another way. Results and
 * problems are said with `announce()`.
 */
export function GitHubRepository({
  projectId,
  projectName,
  go = (url: string) => window.location.assign(url),
}: PartProps) {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const repository = useGitHub((state) =>
    state.projectId === projectId ? state.repository : undefined,
  );
  const [connecting, setConnecting] = useState(false);
  const [found, setProblem] = useState<GitHubProblem | null>(null);

  const say = (next: GitHubProblem) => {
    setProblem(next);
    announce(t(`manage.github.errors.${next}`));
  };

  // GitHub sent the person back without a permission (?github=failed).
  const failed = new URLSearchParams(search).get('github') === 'failed';
  const problem = found ?? (failed && !connecting ? 'linkFailed' : null);

  /** To GitHub and back to this page, with the dialog of the editor open again. */
  const connect = async (privateRepository: boolean) => {
    if (connecting) return;
    setConnecting(true);
    setProblem(null);
    announce(t('manage.github.connecting'));
    const back = new URLSearchParams(search);
    back.set('github', '1');
    try {
      const scope = privateRepository ? 'repo' : 'public_repo';
      go(await githubConnectUrl(scope, `${pathname}?${back.toString()}`));
    } catch (error) {
      setConnecting(false);
      const { code } = (error ?? {}) as { code?: unknown };
      say(code === 'manual_linking_disabled' ? 'linkingOff' : 'connectFailed');
    }
  };

  if (repository === undefined) return <p role="status">{t('common.loading')}</p>;

  const shared = { projectId, connecting, connect, problem, setProblem, say };
  return repository ? (
    <LinkedRepository {...shared} repository={repository} />
  ) : (
    <NewRepository {...shared} projectName={projectName} />
  );
}
