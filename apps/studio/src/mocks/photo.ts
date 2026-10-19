import { blogSketch } from '@ssb/sketch';
import { bypass, http, HttpResponse } from 'msw';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { MockDb } from './db';

/**
 * `POST /projects/{projectId}/sketch/photo` (docs/api/openapi.yaml 0.9.0). With
 * `VITE_VISION_URL` set (e.g. http://127.0.0.1:8000) the photo goes to the real vision service
 * (services/vision); otherwise the answer is a sample drawing of a blog home page, so the studio
 * can be tried without Python.
 */

const types = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxBytes = 12 * 1024 * 1024;

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

/** The sample answer: the blog drawing as pen strokes, as the service would return it. */
export function sampleReading() {
  const sketch = blogSketch({ noise: 2, seed: 7 });
  return {
    sketch: {
      ...sketch,
      strokes: sketch.strokes.map((stroke, index) => ({
        ...stroke,
        id: `photo-${index + 1}`,
        pointer: 'pen' as const,
      })),
    },
    sheet: {
      found: true,
      corners: [
        [180, 290],
        [1270, 285],
        [1290, 1780],
        [230, 1782],
      ],
    },
    marks: new Set(sketch.strokes.map((stroke) => stroke.id.split('-')[0])).size,
  };
}

/** Sends the photo to the real vision service, past the mock. */
async function toVision(visionUrl: string, form: FormData): Promise<Response> {
  return fetch(bypass(new Request(`${visionUrl}/photo`, { method: 'POST', body: form })));
}

export interface PhotoMockOptions {
  /** The vision service to forward photos to (`VITE_VISION_URL`); none: the sample drawing. */
  visionUrl?: string;
  send?: (visionUrl: string, form: FormData) => Promise<Response>;
}

export function photoHandlers(
  db: MockDb,
  delay: () => Promise<unknown>,
  {
    visionUrl = import.meta.env.VITE_VISION_URL as string | undefined,
    send = toVision,
  }: PhotoMockOptions = {},
) {
  return [
    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/sketch/photo'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        if (!db.findProject(user.id, params.projectId)) return errorResponse(404, 'not_found');
        const form = await request.formData().catch(() => null);
        const file = form?.get('file');
        if (!(file instanceof Blob)) return errorResponse(400, 'validation_failed');
        if (!types.has(file.type)) return errorResponse(415, 'unsupported_type');
        if (file.size > maxBytes) return errorResponse(413, 'too_large');

        if (!visionUrl) return HttpResponse.json(sampleReading());
        const forward = new FormData();
        forward.append('file', file, 'sketch.jpg');
        try {
          const answer = await send(visionUrl, forward);
          return HttpResponse.json(await answer.json(), { status: answer.status });
        } catch {
          return errorResponse(503, 'vision_unavailable');
        }
      },
    ),
  ];
}
