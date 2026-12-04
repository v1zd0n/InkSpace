import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl, type User } from '../api/client';
import type { MockDb } from './db';

/** MSW handlers of the Management tab (A17), as described in docs/api/openapi.yaml 0.5.0. */

const hostname = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
  .pipe(z.string().regex(/^(?=.{3,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/));

const schemas = {
  domain: z.object({ name: hostname }),
  invitation: z.object({ email: z.email().max(254), role: z.enum(['editor', 'viewer']) }),
  role: z.object({ role: z.enum(['editor', 'viewer']) }),
  apiKey: z.object({ name: z.string().trim().min(1).max(60) }),
  webhook: z.object({
    url: z.url({ protocol: /^https$/ }).max(2048),
    events: z.array(z.enum(['published', 'form-submitted'])).min(1),
  }),
  module: z.object({ enabled: z.boolean() }),
  seo: z.object({ baseVersion: z.number().int().min(0), seo: z.record(z.string(), z.unknown()) }),
};

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export function manageHandlers(db: MockDb, delay: () => Promise<unknown>) {
  /** Runs `handler` for the logged-in user; 401 without a session, 404 for an empty answer. */
  const route =
    <Params extends Record<string, string>>(
      handler: (user: User, params: Params, request: Request) => unknown,
      status = 200,
    ) =>
    async ({ params, request }: { params: Params; request: Request }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const result = await handler(user, params, request);
      if (result instanceof Response) return result;
      return result ? HttpResponse.json(result, { status }) : errorResponse(404, 'not_found');
    };

  /** Parses the body with `schema`; 400 validation_failed when it does not fit. */
  const parsed = async <T>(request: Request, schema: z.ZodType<T>) => {
    const result = schema.safeParse(await readJson(request));
    return result.success ? result.data : null;
  };
  const invalid = () => errorResponse(400, 'validation_failed');

  type P = { projectId: string };
  return [
    http.get<P>(
      apiUrl('/projects/:projectId/forms'),
      route((user, { projectId }) => db.listForms(user.id, projectId)),
    ),
    http.get<P & { formId: string }>(
      apiUrl('/projects/:projectId/forms/:formId/submissions'),
      route((user, { projectId, formId }) => db.listSubmissions(user.id, projectId, formId)),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/publications'),
      route((user, { projectId }) => db.listPublications(user.id, projectId)),
    ),
    http.post<P & { publicationId: string }>(
      apiUrl('/projects/:projectId/publications/:publicationId/restore'),
      route((user, { projectId, publicationId }) =>
        db.restorePublication(user.id, projectId, publicationId),
      ),
    ),
    http.post<P>(
      apiUrl('/projects/:projectId/unpublish'),
      route((user, { projectId }) => {
        const result = db.unpublish(user.id, projectId);
        if (result === 'not_published') return errorResponse(409, 'not_published');
        return result && new HttpResponse(null, { status: 204 });
      }),
    ),
    http.put<P & { pageId: string }>(
      apiUrl('/projects/:projectId/pages/:pageId/seo'),
      route(async (user, { projectId, pageId }, request) => {
        const body = await parsed(request, schemas.seo);
        if (!body) return invalid();
        const result = db.savePageSeo(user.id, projectId, pageId, body.baseVersion, body.seo);
        if (result.ok) return { version: result.version };
        if (result.reason === 'version_conflict') {
          return HttpResponse.json(
            {
              code: 'version_conflict',
              message: 'The page changed',
              currentVersion: result.currentVersion,
            },
            { status: 409 },
          );
        }
        return result.reason === 'invalid' ? invalid() : null;
      }),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/domain'),
      route((user, { projectId }) => db.getDomain(user.id, projectId)),
    ),
    http.put<P>(
      apiUrl('/projects/:projectId/domain'),
      route(async (user, { projectId }, request) => {
        const body = await parsed(request, schemas.domain);
        return body ? db.setDomain(user.id, projectId, body.name) : invalid();
      }),
    ),
    http.delete<P>(
      apiUrl('/projects/:projectId/domain'),
      route((user, { projectId }) => db.removeDomain(user.id, projectId)),
    ),
    http.post<P>(
      apiUrl('/projects/:projectId/domain/check'),
      route((user, { projectId }) => db.checkDomain(user.id, projectId)),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/analytics'),
      route((user, { projectId }, request) => {
        const days = Number(new URL(request.url).searchParams.get('days') ?? 30);
        const clamped = Number.isInteger(days) ? Math.min(Math.max(days, 1), 365) : 30;
        return db.getAnalytics(user.id, projectId, clamped);
      }),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/team'),
      route((user, { projectId }) => db.getTeam(user.id, projectId)),
    ),
    http.post<P>(
      apiUrl('/projects/:projectId/team/invitations'),
      route(async (user, { projectId }, request) => {
        const body = await parsed(request, schemas.invitation);
        return body ? db.invite(user.id, projectId, body.email, body.role) : invalid();
      }, 201),
    ),
    http.delete<P & { invitationId: string }>(
      apiUrl('/projects/:projectId/team/invitations/:invitationId'),
      route((user, { projectId, invitationId }) =>
        db.cancelInvitation(user.id, projectId, invitationId),
      ),
    ),
    http.patch<P & { memberId: string }>(
      apiUrl('/projects/:projectId/team/members/:memberId'),
      route(async (user, { projectId, memberId }, request) => {
        const body = await parsed(request, schemas.role);
        return body ? db.changeRole(user.id, projectId, memberId, body.role) : invalid();
      }),
    ),
    http.delete<P & { memberId: string }>(
      apiUrl('/projects/:projectId/team/members/:memberId'),
      route((user, { projectId, memberId }) => db.removeMember(user.id, projectId, memberId)),
    ),
    // Invitation links come in e-mails of the real API (B); the mock sends none, so every link
    // is unknown here (404), as an old or cancelled one is.
    http.get<{ token: string }>(
      apiUrl('/invitations/:token'),
      route(() => undefined),
    ),
    http.post<{ token: string }>(
      apiUrl('/invitations/:token/accept'),
      route(() => undefined),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/api-keys'),
      route((user, { projectId }) => db.listApiKeys(user.id, projectId)),
    ),
    http.post<P>(
      apiUrl('/projects/:projectId/api-keys'),
      route(async (user, { projectId }, request) => {
        const body = await parsed(request, schemas.apiKey);
        return body ? db.createApiKey(user.id, projectId, body.name) : invalid();
      }, 201),
    ),
    http.delete<P & { keyId: string }>(
      apiUrl('/projects/:projectId/api-keys/:keyId'),
      route((user, { projectId, keyId }) => db.deleteApiKey(user.id, projectId, keyId)),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/webhooks'),
      route((user, { projectId }) => db.listWebhooks(user.id, projectId)),
    ),
    http.post<P>(
      apiUrl('/projects/:projectId/webhooks'),
      route(async (user, { projectId }, request) => {
        const body = await parsed(request, schemas.webhook);
        return body ? db.createWebhook(user.id, projectId, body.url, body.events) : invalid();
      }, 201),
    ),
    http.delete<P & { webhookId: string }>(
      apiUrl('/projects/:projectId/webhooks/:webhookId'),
      route((user, { projectId, webhookId }) => db.deleteWebhook(user.id, projectId, webhookId)),
    ),
    http.get<P>(
      apiUrl('/projects/:projectId/modules'),
      route((user, { projectId }) => db.listModules(user.id, projectId)),
    ),
    http.patch<P & { moduleId: string }>(
      apiUrl('/projects/:projectId/modules/:moduleId'),
      route(async (user, { projectId, moduleId }, request) => {
        const body = await parsed(request, schemas.module);
        return body ? db.setModule(user.id, projectId, moduleId, body.enabled) : invalid();
      }),
    ),
  ];
}
