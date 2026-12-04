import { checkFiles } from './files.js';
import { githubAnswer, githubCall, type GitHubClientOptions, githubFailure } from './github.js';
import { turnOnGitHubPages } from './githubPages.js';
import { type SyncChanges, syncGitHubRepository } from './githubSync.js';
import { DeployError, type SiteFiles } from './types.js';

/** A repository on GitHub, as the studio shows it. */
export interface GitHubRepository {
  /** `owner/name`. */
  fullName: string;
  owner: string;
  name: string;
  /** The repository's page on github.com. */
  url: string;
  defaultBranch: string;
  private: boolean;
}

/** The licences to choose from, by GitHub's own names of them. */
export const licenceKeys = ['mit', 'apache-2.0', 'gpl-3.0', 'cc0-1.0'] as const;
export type LicenceKey = (typeof licenceKeys)[number];

export interface NewRepositoryOptions extends GitHubClientOptions {
  name: string;
  /** Public by default. */
  private?: boolean;
  description?: string;
  /** GitHub writes this licence, with the owner's name and the year, as LICENSE. */
  licence?: LicenceKey;
  /** The site's address, shown beside the repository. */
  homepage?: string;
}

/**
 * Whether GitHub allows this as a repository name: letters, digits, `.`, `_` and `-`, at most
 * 100, not `.` or `..`, and not ending with `.git` (GitHub would cut it off).
 */
export function isValidRepositoryName(name: string): boolean {
  return (
    /^[A-Za-z0-9._-]{1,100}$/.test(name) &&
    name !== '.' &&
    name !== '..' &&
    !name.toLowerCase().endsWith('.git')
  );
}

interface RepositoryJson {
  name: string;
  full_name: string;
  html_url: string;
  default_branch?: string;
  private: boolean;
  owner: { login: string };
}

interface ValidationJson {
  message?: string;
  errors?: { message?: string; code?: string; field?: string }[];
}

/**
 * A new repository of the token's owner (`POST /user/repos`), with a first commit (a README and
 * the licence), because GitHub's git data API cannot write to an empty repository. A name the owner already
 * has is `name_taken`; a refused token `unauthorized`; a token without the scope to create
 * repositories (`public_repo`, or `repo` for private ones) `forbidden`.
 */
export async function createGitHubRepository(
  options: NewRepositoryOptions,
): Promise<GitHubRepository> {
  if (!isValidRepositoryName(options.name)) {
    throw new DeployError('bad_repository_name', `"${options.name}" is not a repository name`);
  }
  const call = githubCall(options);
  const response = await call('POST', '/user/repos', {
    name: options.name,
    private: options.private ?? false,
    description: options.description,
    ...(options.homepage && { homepage: options.homepage }),
    ...(options.licence && { license_template: options.licence }),
    auto_init: true,
  });
  if (response.status === 422) {
    const problem = (await response.json().catch(() => ({}))) as ValidationJson;
    const words = [problem.message, ...(problem.errors ?? []).map((error) => error.message)];
    if (words.some((word) => word?.includes('already exists'))) {
      throw new DeployError('name_taken', `A repository "${options.name}" exists already`);
    }
    throw new DeployError('bad_repository_name', `GitHub refused the name "${options.name}"`);
  }
  // A token without the scope gets 404 from GitHub, as if the endpoint were not there.
  if (response.status === 404) {
    throw new DeployError('forbidden', 'The token may not create repositories');
  }
  const repository = await githubAnswer<RepositoryJson>(response, 'creating the repository');
  return {
    fullName: repository.full_name,
    owner: repository.owner.login,
    name: repository.name,
    url: repository.html_url,
    defaultBranch: repository.default_branch ?? 'main',
    private: repository.private,
  };
}

/** A failure after the repository was made: it exists, but the site is not (all) in it. */
export class RepositoryCreatedError extends DeployError {
  constructor(
    cause: DeployError,
    readonly repository: GitHubRepository,
  ) {
    super(cause.code, cause.message);
    this.name = 'RepositoryCreatedError';
  }
}

export interface PublishToNewRepositoryOptions extends NewRepositoryOptions {
  files: SiteFiles;
  /** The files as they go into the repository that was made (its Pages are in a folder). */
  prepare?: (repository: GitHubRepository) => SiteFiles;
  /** InkSpace's part of the README. */
  readme?: (repository: GitHubRepository, pagesUrl: string | null) => string;
  message: (changes: SyncChanges) => string;
  /** Whether to turn GitHub Pages on for the repository. */
  pages?: boolean;
  pollMs?: number;
  /** How often to look for the first commit's branch before giving up. */
  maxPolls?: number;
}

export interface PublishToNewRepositoryResult {
  repository: GitHubRepository;
  /** The commit with the site's files. */
  commit: string;
  fileCount: number;
  /** The Pages address (it works once GitHub has built it), or null without Pages. */
  pagesUrl: string | null;
  /** Pages was asked for but GitHub did not turn it on (e.g. a private repository on a free plan). */
  pagesFailed: boolean;
}

/**
 * "Създай GitHub репо": a new repository of the person whose token it is, with the built site
 * as its files on the default branch, a README and a licence, and GitHub Pages turned on if
 * asked. The build of Pages is not waited for: it takes a minute.
 */
export async function publishToNewGitHubRepository(
  options: PublishToNewRepositoryOptions,
): Promise<PublishToNewRepositoryResult> {
  checkFiles(options.files);
  const repository = await createGitHubRepository(options);
  const call = githubCall(options);
  const pollMs = options.pollMs ?? 1000;
  const maxPolls = options.maxPolls ?? 10;
  try {
    // The first commit can take a moment to show after the repository is made.
    const ref = `/repos/${repository.fullName}/git/ref/heads/${encodeURIComponent(repository.defaultBranch)}`;
    for (let poll = 0; ; poll++) {
      const response = await call('GET', ref);
      if (response.ok) break;
      if (response.status !== 404 && response.status !== 409) {
        throw githubFailure(response, 'reading the first commit');
      }
      if (poll + 1 >= maxPolls) {
        throw new DeployError('timeout', 'The new repository got no first commit in time');
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
    // Pages first: its address goes into the README, and the push right after builds it.
    let pagesUrl: string | null = null;
    let pagesFailed = false;
    if (options.pages) {
      try {
        pagesUrl = await turnOnGitHubPages(call, repository.fullName, repository.defaultBranch);
      } catch {
        // The repository is fine without Pages, and the answer says that it is missing.
        pagesFailed = true;
      }
    }
    const pushed = await syncGitHubRepository({
      token: options.token,
      apiUrl: options.apiUrl,
      fetch: options.fetch,
      repository: repository.fullName,
      branch: repository.defaultBranch,
      files: options.prepare?.(repository) ?? options.files,
      readme: options.readme?.(repository, pagesUrl),
      replaceReadme: true,
      message: options.message,
    });
    if (pagesUrl && !options.homepage) {
      // The address beside the repository's description; not worth failing for.
      await call('PATCH', `/repos/${repository.fullName}`, { homepage: pagesUrl }).catch(() => {});
    }
    return {
      repository,
      commit: pushed.commit,
      fileCount: options.files.size,
      pagesUrl,
      pagesFailed,
    };
  } catch (error) {
    if (error instanceof DeployError) throw new RepositoryCreatedError(error, repository);
    throw error;
  }
}
