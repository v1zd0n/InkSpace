import { ApiError } from '../api/client';

/** What can go wrong, as the keys of `manage.github.errors`. */
export type GitHubProblem =
  | 'nameInvalid'
  | 'nameTaken'
  | 'alreadyLinked'
  | 'tokenExpired'
  | 'noPermission'
  | 'repositoryGone'
  | 'siteInvalid'
  | 'network'
  | 'partial'
  | 'failed'
  | 'pushFailed'
  | 'connectFailed'
  | 'linkFailed'
  | 'linkingOff';

/** The problem behind a failed request to the API's GitHub endpoints. */
export function problemOf(error: unknown): GitHubProblem {
  if (!(error instanceof ApiError)) return 'network';
  switch (error.code) {
    case 'github_name_taken':
      return 'nameTaken';
    case 'github_already_linked':
      return 'alreadyLinked';
    case 'github_bad_name':
    case 'validation_failed':
      return 'nameInvalid';
    case 'github_token_invalid':
      return 'tokenExpired';
    case 'github_forbidden':
      return 'noPermission';
    case 'github_repository_missing':
      return 'repositoryGone';
    case 'invalid_site':
      return 'siteInvalid';
    case 'github_unreachable':
      return 'network';
    default: {
      const body = error.body as { repositoryUrl?: unknown } | undefined;
      return typeof body?.repositoryUrl === 'string' ? 'partial' : 'failed';
    }
  }
}

/** Whether the problem is solved by a new permission from GitHub ("Свържи GitHub"). */
export const needsPermission = (problem: GitHubProblem) =>
  problem === 'tokenExpired' || problem === 'noPermission';
