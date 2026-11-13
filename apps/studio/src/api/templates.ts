import { api, ApiError, type Project, type Schemas, unwrap } from './client';

export type Template = Schemas['Template'];

/** The user's own templates ("Моите шаблони"), the newest first. */
export async function listTemplates(): Promise<Template[]> {
  return unwrap(await api.GET('/templates')).items;
}

/** Keeps a frozen copy of a site as a template. */
export async function saveTemplate(projectId: string, name: string): Promise<Template> {
  return unwrap(await api.POST('/templates', { body: { projectId, name } }));
}

/** A new site from one of the templates. */
export async function createSiteFromTemplate(templateId: string, name: string): Promise<Project> {
  return unwrap(
    await api.POST('/templates/{templateId}/sites', {
      params: { path: { templateId } },
      body: { name },
    }),
  );
}

export async function deleteTemplate(templateId: string): Promise<void> {
  const { error, response } = await api.DELETE('/templates/{templateId}', {
    params: { path: { templateId } },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (error as { code?: string } | undefined)?.code ?? 'unexpected_response',
    );
  }
}
