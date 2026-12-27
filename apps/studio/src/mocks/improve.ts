import { blockSchema } from '@ssb/schema';
import { standInImprovement } from '@ssb/sketch';
import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import { i18n, loadLanguage } from '../i18n';
import type { MockDb } from './db';

/**
 * `POST /projects/{projectId}/sketch/improve` (docs/api/openapi.yaml 0.10.0): the stand-in rules
 * of @ssb/sketch answer in place of the AI model, with a note in words for every rule they used.
 */

const requestSchema = z.object({
  image: z
    .string()
    .max(8_000_000)
    .regex(/^data:image\/(png|svg\+xml);base64,/),
  draft: z.array(blockSchema).max(300),
  blocks: z.array(z.object({ type: z.string() }).loose()).min(1),
  language: z.enum(['bg', 'en']).default('bg'),
});

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

export function improveHandlers(db: MockDb, delay: () => Promise<unknown>) {
  return [
    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/sketch/improve'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        if (!db.findProject(user.id, params.projectId)) return errorResponse(404, 'not_found');
        const body = requestSchema.safeParse(await request.json().catch(() => ({})));
        if (!body.success) return errorResponse(400, 'validation_failed');
        const { blocks, rules } = standInImprovement(body.data.draft);
        await loadLanguage(body.data.language);
        const t = i18n.getFixedT(body.data.language);
        const notes = rules.length
          ? rules.map((rule) => t(`sketch.improve.rules.${rule}`))
          : [t('sketch.improve.rules.none')];
        return HttpResponse.json({ blocks, notes });
      },
    ),
  ];
}
