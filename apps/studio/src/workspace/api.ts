import { apiUrl, ApiError } from '../api/client';
import {
  entrySchema,
  entryInput,
  type WorkspaceInput,
  type WorkspaceEntry,
} from '../../../../services/api/src/workspace/contracts';
import { z } from 'zod';

export async function workspaceRequest(
  projectId: string,
  suffix = '',
  method = 'GET',
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(
    apiUrl(`/projects/${encodeURIComponent(projectId)}/workspace${suffix}`),
    {
      method,
      credentials: 'include',
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    },
  );
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { code?: string };
    throw new ApiError(response.status, data.code ?? 'workspace_failed');
  }
  return response.status === 204 ? null : response.json();
}
export async function listWorkspace(projectId: string, kind: WorkspaceInput['kind']) {
  return z
    .object({ items: z.array(entrySchema), revision: z.string() })
    .parse(await workspaceRequest(projectId, `?kind=${kind}`));
}
export async function saveWorkspace(
  projectId: string,
  input: WorkspaceInput,
): Promise<WorkspaceEntry> {
  return entrySchema.parse(await workspaceRequest(projectId, '', 'POST', entryInput.parse(input)));
}
export async function duplicateProject(projectId: string, name: string): Promise<{ id: string }> {
  const response = await fetch(apiUrl(`/projects/${encodeURIComponent(projectId)}/duplicate`), {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new ApiError(response.status, 'duplicate_failed');
  return z.object({ id: z.string() }).parse(await response.json());
}
