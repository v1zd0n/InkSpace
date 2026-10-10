import { data, type LoaderFunctionArgs, redirect, useRouteLoaderData } from 'react-router';

import { ApiError } from '../api/client';
import { getProject, listProjects } from '../api/projects';
import { useEditorStore } from '../editor/editorStore';
import { loginPathFor, paths } from '../paths';
import { useSessionStore } from '../session/sessionStore';

/** When the API says the session has ended, forget the user and go to the login page. */
export function redirectIfSessionEnded(error: unknown, request: Request): void {
  if (error instanceof ApiError && error.status === 401) {
    useSessionStore.getState().setUser(null);
    throw redirect(loginPathFor(request.url));
  }
}

export async function projectsLoader({ request }: LoaderFunctionArgs) {
  try {
    return { projects: await listProjects() };
  } catch (error) {
    redirectIfSessionEnded(error, request);
    throw error;
  }
}

/** Loads the project for the editor and the management pages and opens it in the editor store. */
export async function projectLoader({ request, params }: LoaderFunctionArgs) {
  try {
    const project = await getProject(params.projectId ?? '');
    useEditorStore.getState().openProject(project.id);
    return { project };
  } catch (error) {
    redirectIfSessionEnded(error, request);
    if (error instanceof ApiError && error.status === 404) {
      throw data(null, { status: 404, statusText: 'Project not found' });
    }
    throw error;
  }
}

/** `/p/:projectId` on its own opens the editor. */
export function projectIndexLoader({ params }: LoaderFunctionArgs) {
  return redirect(paths.editor(params.projectId ?? ''));
}

export const projectRouteId = 'project';

/** The open project, for pages under `/p/:projectId`. */
export function useProjectData() {
  const loaded = useRouteLoaderData<typeof projectLoader>(projectRouteId);
  if (!loaded) throw new Error('useProjectData() must be used inside the project route');
  return loaded;
}
