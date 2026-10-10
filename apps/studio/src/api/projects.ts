import { api, type Project, unwrap } from './client';

/** Projects of the logged-in user, most recently changed first. */
export async function listProjects(): Promise<Project[]> {
  return unwrap(await api.GET('/projects')).items;
}

export async function getProject(projectId: string): Promise<Project> {
  return unwrap(await api.GET('/projects/{projectId}', { params: { path: { projectId } } }));
}
