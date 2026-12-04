import { announce } from '@ssb/a11y';
import { pageSlug } from '@ssb/pages';
import { FolderGit2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createGitHubRepository, type GitHubLicence } from '../api/projects';
import { forgetGitHubToken, scopesAllow } from '../supabase/github';
import { loadGitHub, refreshConnection, useGitHub } from './githubStore';
import { type GitHubProblem, needsPermission, problemOf } from './problems';

const namePattern = /^[A-Za-z0-9._-]{1,100}$/;
const licences: readonly GitHubLicence[] = ['mit', 'apache-2.0', 'gpl-3.0', 'cc0-1.0'];

/** The keys of the licences in the translations (they allow no dots). */
const licenceKeys = {
  mit: 'mit',
  'apache-2.0': 'apache20',
  'gpl-3.0': 'gpl30',
  'cc0-1.0': 'cc010',
} as const satisfies Record<GitHubLicence, string>;

export const licenceKey = (licence: GitHubLicence) => licenceKeys[licence];

/** Whether GitHub takes this as a repository name (as `isValidRepositoryName` of @ssb/deploy). */
export function validRepositoryName(name: string): boolean {
  return namePattern.test(name) && name !== '.' && name !== '..' && !/\.git$/i.test(name);
}

/** A repository name from the project's name: "Пекарна Роза" → "pekarna-roza". */
export function suggestedRepositoryName(projectName: string): string {
  return pageSlug(projectName, []).slice(0, 100) || 'site';
}

/** What the two faces of the GitHub part share. */
export interface SharedProps {
  projectId: string;
  connecting: boolean;
  connect: (privateRepository: boolean) => Promise<void>;
  problem: GitHubProblem | null;
  setProblem: (problem: GitHubProblem | null) => void;
  say: (problem: GitHubProblem) => void;
}

/**
 * "Създай GitHub репо": everything is filled in, so one button makes it; without GitHub's
 * permission the same button is "Свържи GitHub".
 */
export function NewRepository({
  projectId,
  projectName,
  connecting,
  connect,
  problem,
  setProblem,
  say,
}: SharedProps & { projectName: string }) {
  const { t } = useTranslation();
  const connection = useGitHub((state) => state.connection);
  const [name, setName] = useState(() => suggestedRepositoryName(projectName));
  const [licence, setLicence] = useState<GitHubLicence>('mit');
  const [isPrivate, setPrivate] = useState(false);
  const [pages, setPages] = useState(true);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const allowed = connection !== null && scopesAllow(connection.scopes, isPrivate);
  const nameProblem = problem === 'nameInvalid' || problem === 'nameTaken' ? problem : null;
  const otherProblem = problem && !nameProblem ? problem : null;

  const create = async () => {
    if (busy || !connection) return;
    const wanted = name.trim();
    if (!validRepositoryName(wanted)) {
      say('nameInvalid');
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    announce(t('manage.github.creating'));
    try {
      const made = await createGitHubRepository(projectId, {
        token: connection.token,
        name: wanted,
        private: isPrivate,
        pages,
        licence,
        push: 'auto',
      });
      // The part turns into the repository's own, which says where it is.
      useGitHub.setState({
        repository: made,
        state: 'idle',
        problem: null,
        pagesFailed: made.pagesFailed,
      });
      announce(
        made.pagesUrl
          ? t('manage.github.doneWithPages', { name: made.fullName, url: made.pagesUrl })
          : t('manage.github.done', { name: made.fullName }),
      );
    } catch (error) {
      const found = problemOf(error);
      if (needsPermission(found)) {
        // A new permission is needed: "Свържи GitHub" comes back.
        forgetGitHubToken();
        refreshConnection();
      }
      setBusy(false);
      say(found);
      if (found === 'nameTaken' || found === 'nameInvalid') nameRef.current?.focus();
      // Somebody made it meanwhile: that one is shown.
      if (found === 'alreadyLinked') await loadGitHub(projectId);
    }
  };

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const pagesHintId = `${id}-pages-hint`;
  const licenceHintId = `${id}-licence-hint`;

  return (
    <>
      <p className="manage-note">
        <FolderGit2 className="icon" aria-hidden="true" />
        {t('manage.github.intro')}
      </p>
      <form
        className="manage-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void (allowed ? create() : connect(isPrivate));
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
        <div className="field">
          <label htmlFor={`${id}-licence`} className="field__label">
            {t('manage.github.licence')}
          </label>
          <select
            id={`${id}-licence`}
            className="field__input"
            value={licence}
            onChange={(event) => setLicence(event.target.value as GitHubLicence)}
            aria-describedby={licenceHintId}
          >
            {licences.map((key) => (
              <option key={key} value={key}>
                {t(`manage.github.licences.${licenceKey(key)}.name`)}
              </option>
            ))}
          </select>
          <p id={licenceHintId} className="field__hint">
            {t(`manage.github.licences.${licenceKey(licence)}.text`)}
          </p>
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
          aria-disabled={busy || connecting || undefined}
        >
          <FolderGit2 className="icon" aria-hidden="true" />
          {allowed
            ? t(busy ? 'manage.github.creating' : 'manage.github.create')
            : t(connecting ? 'manage.github.connecting' : 'manage.github.connect')}
        </button>
      </form>

      {otherProblem && <p className="manage-error">{t(`manage.github.errors.${otherProblem}`)}</p>}
    </>
  );
}
