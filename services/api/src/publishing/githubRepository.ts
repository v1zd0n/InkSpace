import {
  DeployError,
  type LicenceKey,
  licenceKeys,
  pagesBase,
  publishToNewGitHubRepository,
  relativeSite,
  RepositoryCreatedError,
  syncGitHubRepository,
} from '@ssb/deploy';
import { eq } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { type GitHubPushMode, githubRepositories, projects } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { buildProjectSite, loadSite, type PublishDeps } from './publish.js';
import { firstPushMessage, pushMessage, siteReadme } from './readme.js';

/** How the API reaches GitHub: the real API by default; a stand-in in tests. */
export interface GitHubSettings {
  apiUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export interface NewRepositoryInput {
  /** The signed-in person's GitHub OAuth token; used for this request only, never kept. */
  token: string;
  name: string;
  private: boolean;
  pages: boolean;
  licence: LicenceKey;
  push: GitHubPushMode;
}

export interface NewRepositoryAnswer extends LinkedRepository {
  pagesFailed: boolean;
  fileCount: number;
}

/** What a failure of GitHub means for the studio: an error code it turns into words. */
export function githubHttpError(error: DeployError): HttpError {
  const extra =
    error instanceof RepositoryCreatedError
      ? { repository: error.repository.fullName, repositoryUrl: error.repository.url }
      : {};
  switch (error.code) {
    case 'name_taken':
      return new HttpError(409, 'github_name_taken', error.message, extra);
    case 'bad_repository_name':
      return new HttpError(400, 'github_bad_name', error.message, extra);
    // Not 401: that would mean the studio's own session ended.
    case 'unauthorized':
      return new HttpError(422, 'github_token_invalid', error.message, extra);
    case 'forbidden':
      return new HttpError(403, 'github_forbidden', error.message, extra);
    case 'repository_missing':
      return new HttpError(404, 'github_repository_missing', error.message, extra);
    case 'network':
      return new HttpError(502, 'github_unreachable', error.message, extra);
    case 'no_index':
    case 'bad_path':
      return new HttpError(400, 'invalid_site', error.message, extra);
    default:
      return new HttpError(502, 'github_failed', error.message, extra);
  }
}

/** The linked repository of a project, as the studio shows it. */
export interface LinkedRepository {
  fullName: string;
  url: string;
  branch: string;
  private: boolean;
  pagesUrl: string | null;
  licence: LicenceKey;
  push: GitHubPushMode;
  lastCommit: string;
  pushedAt: string;
}

export interface PushAnswer {
  repository: LinkedRepository;
  /** False when GitHub already had exactly this site: no commit was made. */
  changed: boolean;
  commitUrl: string;
  /** How many files the commit added, changed and removed. */
  files: { added: number; changed: number; removed: number };
}

type Deps = Omit<PublishDeps, 'publisher'>;
type Row = typeof githubRepositories.$inferSelect;

const viewOf = (row: Row): LinkedRepository => ({
  fullName: row.fullName,
  url: row.url,
  branch: row.branch,
  private: row.private,
  pagesUrl: row.pagesUrl,
  licence: licenceOf(row.licence),
  push: row.push,
  lastCommit: row.lastCommit,
  pushedAt: row.pushedAt.toISOString(),
});

const licenceOf = (value: string): LicenceKey =>
  licenceKeys.find((key) => key === value) ?? licenceKeys[0];

async function linkedRow(db: Database, projectId: string): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(githubRepositories)
    .where(eq(githubRepositories.projectId, projectId));
  return row ?? null;
}

const notLinked = () =>
  new HttpError(404, 'github_not_linked', 'The project has no GitHub repository');

/** The project, its site and the site's files as they would go online now. */
async function builtSite(deps: Deps, projectId: string, pagesUrl: string | null) {
  const [project] = await deps.db
    .select({ name: projects.name, url: projects.url })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const site = await loadSite(deps.db, projectId);
  const files = await buildProjectSite(deps, projectId, site, project.url ?? pagesUrl ?? undefined);
  return { project, site, files };
}

/** The project's GitHub repository, or null. Any role. */
export async function getGitHubRepository(
  db: Database,
  userId: string,
  projectId: string,
): Promise<LinkedRepository | null> {
  await requireRole(db, userId, projectId, 'viewer');
  const row = await linkedRow(db, projectId);
  return row && viewOf(row);
}

/**
 * "Създай GitHub репо": builds the site as it is now, exactly as it would go online, and puts it
 * in a new repository of the person whose GitHub token comes with the request, with a README
 * about the site and a licence (and on GitHub Pages if asked). The repository is remembered, so
 * later changes go there; the token is not kept or logged. Editors and owners.
 */
export async function createGitHubRepositoryFor(
  deps: Deps,
  github: GitHubSettings,
  userId: string,
  projectId: string,
  input: NewRepositoryInput,
): Promise<NewRepositoryAnswer> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  if (await linkedRow(db, projectId)) {
    throw new HttpError(409, 'github_already_linked', 'The project has a GitHub repository');
  }
  const { project, site, files } = await builtSite(deps, projectId, null);
  try {
    const result = await publishToNewGitHubRepository({
      token: input.token,
      name: input.name,
      private: input.private,
      pages: input.pages,
      licence: input.licence,
      description: project.name,
      ...(project.url && { homepage: project.url }),
      files,
      prepare: ({ fullName }) => relativeSite(files, pagesBase(fullName)),
      readme: (repository, pagesUrl) =>
        siteReadme(site, {
          repository: repository.fullName,
          branch: repository.defaultBranch,
          url: project.url,
          pagesUrl,
          licence: input.licence,
          files: [...files.keys()],
        }),
      message: () => firstPushMessage(site),
      ...github,
    });
    const values = {
      fullName: result.repository.fullName,
      url: result.repository.url,
      branch: result.repository.defaultBranch,
      private: result.repository.private,
      pagesUrl: result.pagesUrl,
      licence: input.licence,
      push: input.push,
      lastCommit: result.commit,
      pushedAt: new Date(),
    };
    const [row] = await db
      .insert(githubRepositories)
      .values({ projectId, ...values })
      .onConflictDoUpdate({ target: githubRepositories.projectId, set: values })
      .returning();
    if (!row) throw new Error('The repository was not saved');
    return { ...viewOf(row), pagesFailed: result.pagesFailed, fileCount: result.fileCount };
  } catch (error) {
    if (error instanceof DeployError) throw githubHttpError(error);
    throw error;
  }
}

/**
 * Sends the site as it is now to its repository's branch, as one commit that says what changed;
 * nothing is committed when nothing changed. The token of the request is used once. Editors and
 * owners.
 */
export async function pushToGitHub(
  deps: Deps,
  github: GitHubSettings,
  userId: string,
  projectId: string,
  token: string,
): Promise<PushAnswer> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const linked = await linkedRow(db, projectId);
  if (!linked) throw notLinked();
  const { project, site, files } = await builtSite(deps, projectId, linked.pagesUrl);
  try {
    const result = await syncGitHubRepository({
      token,
      repository: linked.fullName,
      branch: linked.branch,
      files: relativeSite(files, pagesBase(linked.fullName)),
      readme: siteReadme(site, {
        repository: linked.fullName,
        branch: linked.branch,
        url: project.url,
        pagesUrl: linked.pagesUrl,
        licence: licenceOf(linked.licence),
        files: [...files.keys()],
      }),
      message: (changes) => pushMessage(site, changes),
      ...github,
    });
    const [row] = await db
      .update(githubRepositories)
      .set({ lastCommit: result.commit, pushedAt: new Date() })
      .where(eq(githubRepositories.projectId, projectId))
      .returning();
    if (!row) throw notLinked();
    const { added, changed, removed } = result.changes;
    return {
      repository: viewOf(row),
      changed: result.changed,
      commitUrl: `${row.url}/commit/${result.commit}`,
      files: { added: added.length, changed: changed.length, removed: removed.length },
    };
  } catch (error) {
    if (error instanceof DeployError) throw githubHttpError(error);
    throw error;
  }
}

/** When the changes go to GitHub by themselves. Editors and owners. */
export async function setGitHubPush(
  db: Database,
  userId: string,
  projectId: string,
  push: GitHubPushMode,
): Promise<LinkedRepository> {
  await requireRole(db, userId, projectId, 'editor');
  const [row] = await db
    .update(githubRepositories)
    .set({ push })
    .where(eq(githubRepositories.projectId, projectId))
    .returning();
  if (!row) throw notLinked();
  return viewOf(row);
}

/** Forgets the repository: it stays on GitHub, but changes no longer go there. */
export async function unlinkGitHub(db: Database, userId: string, projectId: string): Promise<void> {
  await requireRole(db, userId, projectId, 'editor');
  await db.delete(githubRepositories).where(eq(githubRepositories.projectId, projectId));
}
