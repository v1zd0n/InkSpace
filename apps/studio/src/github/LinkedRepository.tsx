import { announce } from '@ssb/a11y';
import { ExternalLink, FolderGit2, Upload } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type GitHubPushMode,
  type LinkedGitHubRepository,
  setGitHubPush,
  unlinkGitHub,
} from '../api/projects';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { savedAgo, useNow } from '../editor/save/SaveStatus';
import { scopesAllow } from '../supabase/github';
import { push, useGitHub } from './githubStore';
import { licenceKey, type SharedProps } from './NewRepository';
import { problemOf } from './problems';

const pushModes: readonly GitHubPushMode[] = ['auto', 'publish', 'manual'];

/** A link to GitHub or the site, in a new tab. */
function OutLink({ href, children }: { href: string; children: string }) {
  const { t } = useTranslation();
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <ExternalLink className="icon" aria-hidden="true" />
      <span className="visually-hidden"> {t('manage.github.newTab')}</span>
    </a>
  );
}

/**
 * The repository there is: its links, when the changes go there, "Изпрати промените сега" (or
 * "Свържи GitHub" without its permission) and forgetting it.
 */
export function LinkedRepository({
  projectId,
  repository,
  connecting,
  connect,
  problem,
  setProblem,
  say,
}: SharedProps & { repository: LinkedGitHubRepository }) {
  const { t, i18n } = useTranslation();
  const connection = useGitHub((state) => state.connection);
  const state = useGitHub((value) => value.state);
  const pushProblem = useGitHub((value) => value.problem);
  const pagesFailed = useGitHub((value) => value.pagesFailed);
  const [asking, setAsking] = useState(false);
  const id = useId();

  const allowed = connection !== null && scopesAllow(connection.scopes, repository.private);
  const shown = problem ?? pushProblem;
  const now = useNow();
  const when = savedAgo(Date.parse(repository.pushedAt), now, i18n.language) ?? '';

  const send = async () => {
    if (state === 'pushing') return;
    setProblem(null);
    announce(t('manage.github.pushing'));
    const sent = await push(projectId);
    if (sent) {
      announce(t(sent.changed ? 'manage.github.pushed' : 'manage.github.same'));
    } else {
      const found = useGitHub.getState().problem;
      if (found) say(found);
    }
  };

  const choose = async (mode: GitHubPushMode) => {
    const before = repository;
    useGitHub.setState({ repository: { ...repository, push: mode } });
    try {
      useGitHub.setState({ repository: await setGitHubPush(projectId, mode) });
      announce(t('manage.github.modeSaved'));
    } catch (error) {
      useGitHub.setState({ repository: before });
      say(problemOf(error) === 'network' ? 'network' : 'pushFailed');
    }
  };

  const unlink = async () => {
    setAsking(false);
    try {
      await unlinkGitHub(projectId);
      useGitHub.setState({ repository: null, state: 'idle', problem: null });
      announce(t('manage.github.unlinked'));
    } catch (error) {
      say(problemOf(error) === 'network' ? 'network' : 'pushFailed');
    }
  };

  return (
    <div className="manage-form">
      <ul className="github-links">
        <li>
          <OutLink href={repository.url}>
            {`${t('manage.github.repoLink')}: ${repository.fullName}`}
          </OutLink>
        </li>
        {repository.pagesUrl && (
          <li>
            <OutLink href={repository.pagesUrl}>
              {`${t('manage.github.pagesLink')}: ${repository.pagesUrl}`}
            </OutLink>
          </li>
        )}
        <li>
          <OutLink href={`${repository.url}/commit/${repository.lastCommit}`}>
            {t('manage.github.lastCommit', { when, branch: repository.branch })}
          </OutLink>
        </li>
      </ul>
      <p className="field__hint">
        {t('manage.github.holds', {
          licence: t(`manage.github.licences.${licenceKey(repository.licence)}.short`),
        })}
      </p>
      {pagesFailed && <p className="manage-note">{t('manage.github.errors.pagesFailed')}</p>}

      <fieldset className="github-modes">
        <legend className="field__label">{t('manage.github.when')}</legend>
        {pushModes.map((mode) => (
          <div key={mode} className="field field--check">
            <input
              id={`${id}-${mode}`}
              type="radio"
              name={`${id}-push`}
              checked={repository.push === mode}
              onChange={() => void choose(mode)}
            />
            <label htmlFor={`${id}-${mode}`}>{t(`manage.github.modes.${mode}`)}</label>
          </div>
        ))}
      </fieldset>

      {!allowed && <p className="manage-note">{t('manage.github.reconnectText')}</p>}
      {shown && <p className="manage-error">{t(`manage.github.errors.${shown}`)}</p>}
      <div className="button-group">
        {allowed ? (
          <button
            type="button"
            className="button button--primary"
            aria-disabled={state === 'pushing' || undefined}
            onClick={() => void send()}
          >
            <Upload className="icon" aria-hidden="true" />
            {t(state === 'pushing' ? 'manage.github.pushing' : 'manage.github.pushNow')}
          </button>
        ) : (
          <button
            type="button"
            className="button button--primary"
            aria-disabled={connecting || undefined}
            onClick={() => void connect(repository.private)}
          >
            <FolderGit2 className="icon" aria-hidden="true" />
            {t(connecting ? 'manage.github.connecting' : 'manage.github.connect')}
          </button>
        )}
        <button type="button" className="button" onClick={() => setAsking(true)}>
          {t('manage.github.unlink')}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title={t('manage.github.unlinkTitle')}
        description={t('manage.github.unlinkText', { name: repository.fullName })}
        confirmLabel={t('manage.github.unlink')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void unlink()}
        onCancel={() => setAsking(false)}
      />
    </div>
  );
}
