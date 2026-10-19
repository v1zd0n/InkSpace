import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { MockDb } from './db';

/**
 * A stand-in for the AI rewrite of "Опиши страницата" (A24) in the mock API: fixed rules that
 * change the wording of the studio's description the way a model would – the same facts in the
 * same order, one paragraph for the summary and one for each part. No AI and no network.
 */

type Language = 'bg' | 'en';
type Rule = readonly [RegExp, string | ((match: string, ...groups: string[]) => string)];

const ordinals = {
  bg: ['Първата', 'Втората', 'Третата', 'Четвъртата', 'Петата', 'Шестата', 'Седмата', 'Осмата'],
  en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'],
} as const;

const rules: Record<Language, readonly Rule[]> = {
  bg: [
    [/^Страницата („[^“]*“) има (\d+ част(?:и)?):/, '$1 се състои от $2:'],
    [/На нея има /g, 'Общо на страницата има '],
    [/Главното заглавие е /g, 'Главното заглавие гласи '],
    [/За поправяне: /g, 'Има и какво да се поправи: '],
    [
      /Част (\d+) от \d+: /g,
      (_, position) => {
        const ordinal = ordinals.bg[Number(position) - 1];
        return ordinal ? `${ordinal} част е ` : `Част ${position} е `;
      },
    ],
    // "с" becomes "със" before a word that starts with "с" or "з".
    [/В нея първо има ([сзСЗ])/g, 'Започва със $1'],
    [/В нея първо има /g, 'Започва с '],
    [/, после /g, ', а след това '],
    [/В нея има само /g, 'Там има само '],
    [/В нея още няма нищо\./g, 'Тя още е празна.'],
  ],
  en: [
    [/^The page (“[^”]*”) has (\d+ parts?):/, '$1 is made of $2:'],
    [/It has /g, 'Altogether there are '],
    [/The main heading is /g, 'The main heading reads '],
    [/To fix: /g, 'Still to fix: '],
    [
      /Part (\d+) of \d+: /g,
      (_, position) => {
        const ordinal = ordinals.en[Number(position) - 1];
        return ordinal ? `The ${ordinal} part is ` : `Part ${position} is `;
      },
    ],
    [/It starts with /g, 'It opens with '],
    [/, then /g, ', followed by '],
    [/It only has /g, 'All it holds is '],
    [/It is still empty\./g, 'Nothing is in it yet.'],
  ],
};

const partStart: Record<Language, RegExp> = {
  bg: /\s(?=Част \d+ от \d+: )/,
  en: /\s(?=Part \d+ of \d+: )/,
};

/** The description in other words: a paragraph for the summary and one for each part. */
export function naturalWording(text: string, language: Language): string {
  return text
    .trim()
    .split(partStart[language])
    .map((paragraph) =>
      rules[language].reduce(
        (result, [pattern, replacement]) =>
          typeof replacement === 'string'
            ? result.replace(pattern, replacement)
            : result.replace(pattern, replacement),
        paragraph.trim(),
      ),
    )
    .join('\n\n');
}

const requestSchema = z.object({
  text: z.string().trim().min(1).max(20000),
  language: z.enum(['bg', 'en']).default('bg'),
  level: z.enum(['summary', 'detailed']).default('summary'),
});

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

/** `POST /projects/{projectId}/assistant/describe` (docs/api/openapi.yaml 0.8.0). */
export function describeHandlers(db: MockDb, delay: () => Promise<unknown>) {
  return [
    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/assistant/describe'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        if (!db.findProject(user.id, params.projectId)) return errorResponse(404, 'not_found');
        const body = requestSchema.safeParse(await request.json().catch(() => ({})));
        if (!body.success) return errorResponse(400, 'validation_failed');
        return HttpResponse.json({ text: naturalWording(body.data.text, body.data.language) });
      },
    ),
  ];
}
