import { announce } from '@ssb/a11y';
import { pageSlug } from '@ssb/pages';
import { ExternalLink, FolderGit2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ApiError } from '../../api/client';
import { createGitHubRepository, type GitHubRepository } from '../../api/projects';
import { useSessionStore } from '../../session/sessionStore';
import {
  forgetGitHubToken,
  githubConnectUrl,
  githubLinked,
  scopesAllow,
  storedGitHubToken,
} from '../../supabase/github';
import { PanelPart } from '../parts';

/** What can go wrong, as the keys of `manage.github.errors`. */
export type GitHubProblem =
  'nameInvalid' | 'nameTaken' | 'tokenExpired' | 'noPermission' | 'network' | 'partial' | 'failed';

const namePattern = /^[A-Za-z0-9._-]{1,100}$/;

/** Whether GitHub takes this as a repository name (as `isValidRepositoryName` of @ssb/deploy). */
export function validRepositoryName(name: string): boolean {
  return namePattern.test(name) && name !== '.' && name !== '..' && !/\.git$/i.test(name);
}

/** A repository name from the project's name: "Пекарна Роза" → "pekarna-roza". */
export function suggestedRepositoryName(projectName: string): string {
  return pageSlug(projectName, []).slice(0, 100) || 'site';
}

/** The problem behind a failed request to the API's GitHub endpoint. */
export function problemOf(error: unknown): GitHubProblem {
  if (!(error instanceof ApiError)) return 'network';
  switch (error.code) {
    case 'github_name_taken':
      return 'nameTaken';
    case 'github_bad_name':
    case 'validation_failed':
      return 'nameInvalid';
    case 'github_token_invalid':
      return 'tokenExpired';
    case 'github_forbidden':
      return 'noPermission';
    case 'github_unreachable':
      return 'network';
    default: {
      const body = error.body as { repositoryUrl?: unknown } | undefined;
      return typeof body?.repositoryUrl === 'string' ? 'partial' : 'failed';
    }
  }
}

/**
 * "GitHub репо" in Publishing, for people signed in with GitHub: a new repository of theirs with
 * the site's files, named after the project (editable), public unless "Частно" is ticked, with
 * GitHub Pages if wanted. Without GitHub's permission yet (or when GitHub refused the token)
 * "Свържи GitHub" asks for it first. Every result and problem is said with `announce()`.
 */
export function GitHubRepositoryPart({
  projectId,
  projectName,
  go = (url: string) => window.location.assign(url),
}: {
  projectId: string;
  projectName: string;
  /** Where the browser goes to GitHub (injected in tests). */
  go?: (url: string) => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const userId = useSessionStore((state) => state.user?.id ?? null);
  const [linked, setLinked] = useState(false);
  const [connection, setConnection] = useState(() => (userId ? storedGitHubToken(userId) : null));
  const [name, setName] = useState(() => suggestedRepositoryName(projectName));
  const [isPrivate, setPrivate] = useState(false);
  const [pages, setPages] = useState(true);
  const [state, setState] = useState<'idle' | 'busy' | 'connecting'>('idle');
  const [problem, setProblem] = useState<GitHubProblem | 'connectFailed' | null>(null);
  const [made, setMade] = useState<GitHubRepository | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    let current = true;
    githubLinked().then(
      (yes) => current && setLinked(yes),
      () => current && setLinked(false),
    );
    return () => {
      current = false;
    };
  }, []);

  if (!linked) return null;

  const allowed = connection !== null && scopesAllow(connection.scopes, isPrivate);
  const nameProblem = problem === 'nameInvalid' || problem === 'nameTaken' ? problem : null;
  const otherProblem = problem && !nameProblem ? problem : null;

  const say = (next: GitHubProblem | 'connectFailed') => {
    setProblem(next);
    announce(t(`manage.github.errors.${next}`));
  };

  const connect = async () => {
    if (state !== 'idle') return;
    setState('connecting');
    setProblem(null);
    announce(t('manage.github.connecting'));
    try {
      go(await githubConnectUrl(isPrivate ? 'repo' : 'public_repo', pathname));
    } catch {
      setState('idle');
      say('connectFailed');
    }
  };

  const create = async () => {
    if (state !== 'idle' || !connection) return;
    const wanted = name.trim();
    if (!validRepositoryName(wanted)) {
      say('nameInvalid');
      nameRef.current?.focus();
      return;
    }
    setState('busy');
    setProblem(null);
    setMade(null);
    announce(t('manage.github.creating'));
    try {
      const repository = await createGitHubRepository(projectId, {
        token: connection.token,
        name: wanted,
        private: isPrivate,
        pages,
      });
      setMade(repository);
      announce(
        repository.pagesUrl
          ? t('manage.github.doneWithPages', {
              name: repository.fullName,
              url: repository.pagesUrl,
            })
          : t('manage.github.done', { name: repository.fullName }),
      );
    } catch (error) {
      const found = problemOf(error);
      if (found === 'tokenExpired' || found === 'noPermission') {
        // A new permission is needed: "Свържи GitHub" comes back.
        forgetGitHubToken();
        setConnection(null);
      }
      say(found);
      if (found === 'nameTaken' || found === 'nameInvalid') nameRef.current?.focus();
    } finally {
      setState('idle');
    }
  };

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const pagesHintId = `${id}-pages-hint`;
  const newTab = <span className="visually-hidden"> {t('manage.github.newTab')}</span>;

  return (
    <PanelPart title={t('manage.github.title')}>
      <p className="manage-note">
        <FolderGit2 className="icon" aria-hidden="true" />
        {t('manage.github.intro')}
      </p>
      <form
        className="manage-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void (allowed ? create() : connect());
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-name`} className="field__label">
            {t('manage.github.name')}
          </label>
          <p id={hintId} className="field__hint">
            {t('manage.github.nameHint')}
          </p>
          <input
            ref={nameRef}
            id={`${id}-name`}
            name="repository"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={100}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (nameProblem) setProblem(null);
            }}
            aria-invalid={nameProblem ? true : undefined}
            aria-describedby={nameProblem ? `${hintId} ${errorId}` : hintId}
            className="field__input"
          />
          {nameProblem && (
            <p id={errorId} className="field__error">
              {t(`manage.github.errors.${nameProblem}`)}
            </p>
          )}
        </div>
        <div className="field field--check">
          <input
            id={`${id}-private`}
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setPrivate(event.target.checked)}
          />
          <label htmlFor={`${id}-private`}>{t('manage.github.private')}</label>
        </div>
        <div className="field field--check">
          <input
            id={`${id}-pages`}
            type="checkbox"
            checked={pages}
            onChange={(event) => setPages(event.target.checked)}
            aria-describedby={isPrivate ? pagesHintId : undefined}
          />
          <label htmlFor={`${id}-pages`}>{t('manage.github.pages')}</label>
        </div>
        {isPrivate && pages && (
          <p id={pagesHintId} className="field__hint">
            {t('manage.github.pagesPrivateHint')}
          </p>
        )}

        {!allowed && (
          <p className="manage-note">
            {t(isPrivate ? 'manage.github.connectPrivateText' : 'manage.github.connectText')}
          </p>
        )}
        <button
          type="submit"
          className="button button--primary"
          aria-disabled={state !== 'idle' || undefined}
        >
          <FolderGit2 className="icon" aria-hidden="true" />
          {allowed
            ? state === 'busy'
              ? t('manage.github.creating')
              : t('manage.github.create')
            : state === 'connecting'
              ? t('manage.github.connecting')
              : t('manage.github.connect')}
        </button>
      </form>

      {otherProblem && <p className="manage-error">{t(`manage.github.errors.${otherProblem}`)}</p>}

      {made && (
        <div className="manage-note manage-note--success">
          <p>
            {made.pagesUrl
              ? t('manage.github.doneWithPages', { name: made.fullName, url: made.pagesUrl })
              : t('manage.github.done', { name: made.fullName })}
          </p>
          <ul>
            <li>
              <a href={made.url} target="_blank" rel="noreferrer">
                {t('manage.github.repoLink')}: {made.fullName}
                <ExternalLink className="icon" aria-hidden="true" />
                {newTab}
              </a>
            </li>
            {made.pagesUrl && (
              <li>
                <a href={made.pagesUrl} target="_blank" rel="noreferrer">
                  {t('manage.github.pagesLink')}: {made.pagesUrl}
                  <ExternalLink className="icon" aria-hidden="true" />
                  {newTab}
                </a>
              </li>
            )}
          </ul>
          {made.pagesFailed && <p>{t('manage.github.errors.pagesFailed')}</p>}
        </div>
      )}
    </PanelPart>
  );
}
