import type { Seo } from '@ssb/schema';

import { ApiError, api, type Schemas, toApiError, unwrap } from './client';
import { VersionConflictError } from './pages';

/** Calls of the Management tab (A17), as described in docs/api/openapi.yaml. */

export type FormList = Schemas['FormList'];
export type Submission = Schemas['Submission'];
export type Publication = Schemas['Publication'];
export type DomainState = Schemas['DomainState'];
export type Analytics = Schemas['Analytics'];
export type Team = Schemas['Team'];
export type TeamMember = Schemas['TeamMember'];
export type ApiKey = Schemas['ApiKey'];
export type Webhook = Schemas['Webhook'];
export type FeatureModule = Schemas['FeatureModule'];
export type InviteRole = Schemas['InvitationRequest']['role'];
export type InvitationDetails = Schemas['InvitationDetails'];
export type AcceptedInvitation = Schemas['AcceptedInvitation'];
export type WebhookEvent = Schemas['WebhookRequest']['events'][number];

const project = (projectId: string) => ({ params: { path: { projectId } } });

export async function listForms(projectId: string): Promise<FormList> {
  return unwrap(await api.GET('/projects/{projectId}/forms', project(projectId)));
}

export async function listSubmissions(projectId: string, formId: string): Promise<Submission[]> {
  return unwrap(
    await api.GET('/projects/{projectId}/forms/{formId}/submissions', {
      params: { path: { projectId, formId } },
    }),
  ).items;
}

export async function listPublications(projectId: string): Promise<Publication[]> {
  return unwrap(await api.GET('/projects/{projectId}/publications', project(projectId))).items;
}

export async function restorePublication(projectId: string, publicationId: string) {
  return unwrap(
    await api.POST('/projects/{projectId}/publications/{publicationId}/restore', {
      params: { path: { projectId, publicationId } },
    }),
  );
}

/**
 * Takes the site offline (editors and owners). Nothing is deleted: publishing again or bringing
 * back a publication puts it online at the same address.
 */
export async function unpublishProject(projectId: string): Promise<void> {
  const { response, error } = await api.POST('/projects/{projectId}/unpublish', project(projectId));
  if (!response.ok) throw toApiError(response, error);
}

/** Saves the search texts of a page; returns the page's new version. */
export async function savePageSeo(
  projectId: string,
  pageId: string,
  baseVersion: number,
  seo: Seo,
): Promise<number> {
  try {
    return unwrap(
      await api.PUT('/projects/{projectId}/pages/{pageId}/seo', {
        params: { path: { projectId, pageId } },
        body: { baseVersion, seo },
      }),
    ).version;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'version_conflict') {
      const current = (error.body as { currentVersion?: number } | undefined)?.currentVersion;
      throw new VersionConflictError(typeof current === 'number' ? current : baseVersion);
    }
    throw error;
  }
}

export async function getDomain(projectId: string): Promise<DomainState> {
  return unwrap(await api.GET('/projects/{projectId}/domain', project(projectId)));
}

export async function setDomain(projectId: string, name: string): Promise<DomainState> {
  return unwrap(
    await api.PUT('/projects/{projectId}/domain', { ...project(projectId), body: { name } }),
  );
}

export async function checkDomain(projectId: string): Promise<DomainState> {
  return unwrap(await api.POST('/projects/{projectId}/domain/check', project(projectId)));
}

export async function removeDomain(projectId: string): Promise<DomainState> {
  return unwrap(await api.DELETE('/projects/{projectId}/domain', project(projectId)));
}

export async function getAnalytics(projectId: string, days = 30): Promise<Analytics> {
  return unwrap(
    await api.GET('/projects/{projectId}/analytics', {
      params: { path: { projectId }, query: { days } },
    }),
  );
}

export async function getTeam(projectId: string): Promise<Team> {
  return unwrap(await api.GET('/projects/{projectId}/team', project(projectId)));
}

export async function invite(projectId: string, email: string, role: InviteRole): Promise<Team> {
  return unwrap(
    await api.POST('/projects/{projectId}/team/invitations', {
      ...project(projectId),
      body: { email, role },
    }),
  );
}

export async function cancelInvitation(projectId: string, invitationId: string): Promise<Team> {
  return unwrap(
    await api.DELETE('/projects/{projectId}/team/invitations/{invitationId}', {
      params: { path: { projectId, invitationId } },
    }),
  );
}

export async function changeRole(
  projectId: string,
  memberId: string,
  role: InviteRole,
): Promise<Team> {
  return unwrap(
    await api.PATCH('/projects/{projectId}/team/members/{memberId}', {
      params: { path: { projectId, memberId } },
      body: { role },
    }),
  );
}

export async function removeMember(projectId: string, memberId: string): Promise<Team> {
  return unwrap(
    await api.DELETE('/projects/{projectId}/team/members/{memberId}', {
      params: { path: { projectId, memberId } },
    }),
  );
}

/** What the invitation link with this secret offers (404 when it is unknown or was used). */
export async function getInvitation(token: string): Promise<InvitationDetails> {
  return unwrap(await api.GET('/invitations/{token}', { params: { path: { token } } }));
}

/** Joins the team of an invitation link; the link stops working. */
export async function acceptInvitation(token: string): Promise<AcceptedInvitation> {
  return unwrap(await api.POST('/invitations/{token}/accept', { params: { path: { token } } }));
}

export async function listApiKeys(projectId: string): Promise<ApiKey[]> {
  return unwrap(await api.GET('/projects/{projectId}/api-keys', project(projectId))).items;
}

/** A new key: the whole key is in the answer only this once. */
export async function createApiKey(projectId: string, name: string) {
  return unwrap(
    await api.POST('/projects/{projectId}/api-keys', { ...project(projectId), body: { name } }),
  );
}

export async function deleteApiKey(projectId: string, keyId: string): Promise<ApiKey[]> {
  return unwrap(
    await api.DELETE('/projects/{projectId}/api-keys/{keyId}', {
      params: { path: { projectId, keyId } },
    }),
  ).items;
}

export async function listWebhooks(projectId: string): Promise<Webhook[]> {
  return unwrap(await api.GET('/projects/{projectId}/webhooks', project(projectId))).items;
}

export async function createWebhook(
  projectId: string,
  url: string,
  events: WebhookEvent[],
): Promise<Webhook[]> {
  return unwrap(
    await api.POST('/projects/{projectId}/webhooks', {
      ...project(projectId),
      body: { url, events },
    }),
  ).items;
}

export async function deleteWebhook(projectId: string, webhookId: string): Promise<Webhook[]> {
  return unwrap(
    await api.DELETE('/projects/{projectId}/webhooks/{webhookId}', {
      params: { path: { projectId, webhookId } },
    }),
  ).items;
}

export async function listModules(projectId: string): Promise<FeatureModule[]> {
  return unwrap(await api.GET('/projects/{projectId}/modules', project(projectId))).items;
}

export async function setModule(
  projectId: string,
  moduleId: string,
  enabled: boolean,
): Promise<FeatureModule[]> {
  return unwrap(
    await api.PATCH('/projects/{projectId}/modules/{moduleId}', {
      params: { path: { projectId, moduleId } },
      body: { enabled },
    }),
  ).items;
}
