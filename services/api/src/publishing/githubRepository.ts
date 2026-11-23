import { DeployError, publishToNewGitHubRepository, RepositoryCreatedError } from '@ssb/deploy';
import { eq } from 'drizzle-orm';

import { projects } from '../db/schema.js';
import { HttpError, notFound } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { buildProjectSite, loadSite, type PublishDeps } from './publish.js';
import { siteNameOf } from './siteName.js';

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
}

export interface NewRepositoryAnswer {
  fullName: string;
  url: string;
  private: boolean;
  pagesUrl: string | null;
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
    case 'network':
      return new HttpError(502, 'github_unreachable', error.message, extra);
    case 'no_index':
    case 'bad_path':
      return new HttpError(400, 'invalid_site', error.message, extra);
    default:
      return new HttpError(502, 'github_failed', error.message, extra);
  }
}

/**
 * "Създай GitHub репо": builds the site as it is now, exactly as it would go online, and puts it
 * in a new repository of the person whose GitHub token comes with the request (and on GitHub
 * Pages if asked). The token is not kept or logged. Editors and owners.
 */
export async function createGitHubRepositoryFor(
  deps: Omit<PublishDeps, 'publisher'>,
  github: GitHubSettings,
  userId: string,
  projectId: string,
  input: NewRepositoryInput,
): Promise<NewRepositoryAnswer> {
  const { db } = deps;
  await requireRole(db, userId, projectId, 'editor');
  const [project] = await db
    .select({ name: projects.name, siteName: projects.siteName, url: projects.url })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw notFound('Project');
  const site = await loadSite(db, projectId);
  const files = await buildProjectSite(deps, projectId, site, project.url ?? undefined);
  try {
    const result = await publishToNewGitHubRepository({
      token: input.token,
      name: input.name,
      private: input.private,
      pages: input.pages,
      description: project.name,
      site: project.siteName ?? siteNameOf(project.name),
      files,
      ...github,
    });
    return {
      fullName: result.repository.fullName,
      url: result.repository.url,
      private: result.repository.private,
      pagesUrl: result.pagesUrl,
      pagesFailed: result.pagesFailed,
      fileCount: result.fileCount,
    };
  } catch (error) {
    if (error instanceof DeployError) throw githubHttpError(error);
    throw error;
  }
}
