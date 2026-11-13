import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { MockDb } from './db';

const nameSchema = z.string().trim().min(1).max(80);

const fail = (status: number, code: string, fields?: Record<string, string>) =>
  HttpResponse.json<ApiErrorBody>({ code, message: code, ...(fields && { fields }) }, { status });

/** "Моите шаблони", as the API answers them (services/api/src/templates). */
export function templateHandlers(db: MockDb) {
  return [
    http.get(apiUrl('/templates'), () => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      return HttpResponse.json({ items: db.listTemplates(user.id) });
    }),

    http.post(apiUrl('/templates'), async ({ request }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      const body = z
        .object({ projectId: z.string().min(1), name: nameSchema })
        .safeParse(await request.json().catch(() => null));
      if (!body.success) return fail(400, 'validation_failed', { name: 'required' });
      const template = db.saveTemplate(user.id, body.data.projectId, body.data.name);
      return template ? HttpResponse.json(template, { status: 201 }) : fail(404, 'not_found');
    }),

    http.post<{ templateId: string }>(
      apiUrl('/templates/:templateId/sites'),
      async ({ request, params }) => {
        const user = db.sessionUser();
        if (!user) return fail(401, 'unauthorized');
        const body = z
          .object({ name: nameSchema })
          .safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'validation_failed', { name: 'required' });
        const project = db.siteFromTemplate(user.id, params.templateId, body.data.name);
        return project ? HttpResponse.json(project, { status: 201 }) : fail(404, 'not_found');
      },
    ),

    http.delete<{ templateId: string }>(apiUrl('/templates/:templateId'), ({ params }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      return db.deleteTemplate(user.id, params.templateId)
        ? new HttpResponse(null, { status: 204 })
        : fail(404, 'not_found');
    }),
  ];
}
