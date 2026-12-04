import {
  api,
  ApiError,
  type FormSettings,
  type Project,
  type PublishResult,
  type Schemas,
  type SiteCheck,
  unwrap,
} from './client';
import { saveWorkspace } from '../workspace/api';
import { i18n } from '../i18n';

/** Projects of the logged-in user, most recently changed first. */
export async function listProjects(): Promise<Project[]> {
  return unwrap(await api.GET('/projects')).items;
}

export async function getProject(projectId: string): Promise<Project> {
  return unwrap(await api.GET('/projects/{projectId}', { params: { path: { projectId } } }));
}

/** A new project with an empty home page and the default design tokens. */
export async function createProject(name: string): Promise<Project> {
  return unwrap(await api.POST('/projects', { body: { name } }));
}

/** "Любим" and "Архивирай": the user's own marks on a project; only what is given changes. */
export async function markProject(
  projectId: string,
  marks: { favourite?: boolean; archived?: boolean },
): Promise<Project> {
  return unwrap(
    await api.PATCH('/projects/{projectId}/mark', {
      params: { path: { projectId } },
      body: marks,
    }),
  );
}

/** Deletes a project for good, with its pages, pictures and published site (owner only). */
export async function deleteProject(projectId: string): Promise<void> {
  const { error, response } = await api.DELETE('/projects/{projectId}', {
    params: { path: { projectId } },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (error as { code?: string } | undefined)?.code ?? 'unexpected_response',
    );
  }
}

/** Builds the site and puts it online. */
export async function publishProject(projectId: string): Promise<PublishResult> {
  await saveWorkspace(projectId, {
    kind: 'version',
    name: i18n.t('beforePublish', { ns: 'workspace' }),
    data: {},
  });
  return unwrap(
    await api.POST('/projects/{projectId}/publish', { params: { path: { projectId } } }),
  );
}

export type GitHubRepository = Schemas['GitHubRepository'];
export type LinkedGitHubRepository = Schemas['LinkedGitHubRepository'];
export type GitHubLicence = Schemas['GitHubLicence'];
export type GitHubPushMode = Schemas['GitHubPushMode'];
export type GitHubPush = Schemas['GitHubPush'];

/**
 * "Създай GitHub репо": the site as it is now in a new GitHub repository of the person whose
 * GitHub token is given, with a README and a licence (optionally with GitHub Pages). Failures are `ApiError`s with codes
 * like `github_name_taken`, `github_token_invalid`, `github_forbidden`, `github_unreachable`.
 */
export async function createGitHubRepository(
  projectId: string,
  input: Schemas['NewGitHubRepository'],
): Promise<GitHubRepository> {
  return unwrap(
    await api.POST('/projects/{projectId}/github-repository', {
      params: { path: { projectId } },
      body: input,
    }),
  );
}

/** The repository the changes of the site go to, or null. */
export async function getGitHubRepository(
  projectId: string,
): Promise<LinkedGitHubRepository | null> {
  return unwrap(
    await api.GET('/projects/{projectId}/github-repository', { params: { path: { projectId } } }),
  ).repository;
}

/** Sends the site as it is saved to its repository: one commit, or none when nothing changed. */
export async function pushToGitHub(projectId: string, token: string): Promise<GitHubPush> {
  return unwrap(
    await api.POST('/projects/{projectId}/github-repository/push', {
      params: { path: { projectId } },
      body: { token },
    }),
  );
}

/** When the changes go to GitHub by themselves. */
export async function setGitHubPush(
  projectId: string,
  push: GitHubPushMode,
): Promise<LinkedGitHubRepository> {
  return unwrap(
    await api.PATCH('/projects/{projectId}/github-repository', {
      params: { path: { projectId } },
      body: { push },
    }),
  );
}

/** Forgets the repository (it stays on GitHub). */
export async function unlinkGitHub(projectId: string): Promise<void> {
  const { error, response } = await api.DELETE('/projects/{projectId}/github-repository', {
    params: { path: { projectId } },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (error as { code?: string } | undefined)?.code ?? 'unexpected_response',
    );
  }
}

/** The file name in a `content-disposition` header, or `fallback` when it has none. */
export function attachmentName(header: string | null, fallback = 'site.zip'): string {
  return header?.match(/filename="([^"]+)"/)?.[1] ?? fallback;
}

/** The site as a ZIP to save ("Свали сайта"), with the name the API gives it. */
export async function downloadSite(projectId: string): Promise<{ blob: Blob; fileName: string }> {
  const result = await api.GET('/projects/{projectId}/export', {
    params: { path: { projectId } },
    parseAs: 'blob',
  });
  const blob = unwrap(result) as unknown as Blob;
  return { blob, fileName: attachmentName(result.response.headers.get('content-disposition')) };
}

/** The icon of the published site: one of its pictures, or null for the one made from its name. */
export async function getSiteIcon(projectId: string): Promise<{ icon: string | null }> {
  return unwrap(await api.GET('/projects/{projectId}/icon', { params: { path: { projectId } } }));
}

export async function saveSiteIcon(
  projectId: string,
  icon: string | null,
): Promise<{ icon: string | null }> {
  return unwrap(
    await api.PUT('/projects/{projectId}/icon', {
      params: { path: { projectId } },
      body: { icon },
    }),
  );
}

/** The last check of the site that is online; null when it has not been checked. */
export async function getSiteCheck(projectId: string): Promise<SiteCheck | null> {
  return unwrap(
    await api.GET('/projects/{projectId}/site-check', { params: { path: { projectId } } }),
  ).check;
}

/** Checks the site that is online now (editors and owners); `not_published` when none is. */
export async function runSiteCheck(projectId: string): Promise<SiteCheck> {
  return unwrap(
    await api.POST('/projects/{projectId}/site-check', { params: { path: { projectId } } }),
  );
}

/** Where the messages of the site's forms go. */
export async function getFormSettings(projectId: string): Promise<FormSettings> {
  return unwrap(
    await api.GET('/projects/{projectId}/forms/settings', { params: { path: { projectId } } }),
  );
}

export async function saveFormSettings(
  projectId: string,
  settings: FormSettings,
): Promise<FormSettings> {
  return unwrap(
    await api.PUT('/projects/{projectId}/forms/settings', {
      params: { path: { projectId } },
      body: settings,
    }),
  );
}
