import { api, type FormSettings, type Project, type PublishResult, unwrap } from './client';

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

/** Builds the site and puts it online. */
export async function publishProject(projectId: string): Promise<PublishResult> {
  return unwrap(
    await api.POST('/projects/{projectId}/publish', { params: { path: { projectId } } }),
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
