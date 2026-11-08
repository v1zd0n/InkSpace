import { blockSchema } from '@ssb/schema';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';
import type { AiHelper } from './standIn.js';

const language = z.enum(['bg', 'en']).default('bg');

const descriptionRequestSchema = z
  .object({
    text: z.string().trim().min(1, 'required').max(20000, 'too_long'),
    language,
    level: z.enum(['summary', 'detailed']).default('summary'),
  })
  .meta({ id: 'DescriptionRewriteRequest' });
const descriptionSchema = z.object({ text: z.string() }).meta({ id: 'DescriptionRewrite' });

const improveRequestSchema = z
  .object({
    image: z
      .string()
      .max(8_000_000, 'too_long')
      .regex(/^data:image\/(png|svg\+xml);base64,/, 'invalid'),
    draft: z.array(blockSchema).max(300),
    blocks: z.array(z.object({ type: z.string() }).loose()).min(1, 'required'),
    language,
  })
  .meta({ id: 'SketchImproveRequest' });
const improvementSchema = z
  .object({ blocks: z.array(blockSchema), notes: z.array(z.string()).max(20) })
  .meta({ id: 'SketchImprovement' });

const altTextRequestSchema = z
  .object({
    image: z.string().min(1, 'required').max(12_000_000, 'too_long'),
    context: z.string().max(2000, 'too_long').default(''),
    language,
  })
  .meta({ id: 'AltTextRequest' });
const altTextSchema = z.object({ alt: z.string().max(250) }).meta({ id: 'AltTextSuggestion' });

const cleanTextRequestSchema = z
  .object({ text: z.string().min(1, 'required').max(10_000, 'too_long'), language })
  .meta({ id: 'CleanTextRequest' });
const cleanTextSchema = z.object({ text: z.string() }).meta({ id: 'CleanText' });

const assistantDown = errorSchema.describe(
  'The assistant is not available right now (`assistant_unavailable`).',
);
const modelDown = errorSchema.describe(
  'The AI model is not available right now (`ai_unavailable`).',
);

const rulesNote =
  ' Until an AI model is connected the answers come from fixed rules (the same as the ' +
  "studio's mock API).";

/** Runs a helper; when it fails, the studio gets 503 and keeps what it had. */
async function answer<T>(code: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new HttpError(503, code, 'The AI helper is not available right now', {
      reason: (error as Error).message,
    });
  }
}

/**
 * The AI helpers of the studio: a page description in natural words (A24), improving a page
 * drafted from a drawing (A23), and for the blog a picture's description and dictated text with
 * punctuation. The assistant's chat is a separate endpoint (services/agent).
 */
export const aiRoutes: FastifyPluginAsyncZod<{ db: Database; ai: AiHelper }> = async (
  app,
  { db, ai },
) => {
  app.post(
    '/projects/:projectId/assistant/describe',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'rewriteDescription',
        summary: 'Rewrite a description of a page in more natural words (optional)',
        description: `For everybody on the team: the same facts in the same order.${rulesNote}`,
        params: projectParamsSchema,
        body: descriptionRequestSchema,
        response: {
          200: descriptionSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          404: errors.notFound,
          503: assistantDown,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'viewer');
      const text = await answer('assistant_unavailable', () => ai.rewriteDescription(request.body));
      return { text };
    },
  );

  app.post(
    '/projects/:projectId/sketch/improve',
    {
      schema: {
        tags: ['sketch'],
        operationId: 'improveSketch',
        summary: 'Ask an AI model to improve the page drafted from a drawing',
        description:
          'Editors and the owner. Nothing is saved: the studio checks the answer and people ' +
          `accept it or keep their draft.${rulesNote}`,
        params: projectParamsSchema,
        body: improveRequestSchema,
        response: {
          200: improvementSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          503: modelDown,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'editor');
      const { image, draft, language: lang } = request.body;
      return answer('ai_unavailable', () => ai.improveSketch({ image, draft, language: lang }));
    },
  );

  app.post(
    '/projects/:projectId/assistant/alt-text',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'suggestAltText',
        summary: 'Suggest a description of a picture for people who cannot see it (B22)',
        description: `Editors and the owner.${rulesNote}`,
        params: projectParamsSchema,
        body: altTextRequestSchema,
        response: {
          200: altTextSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          503: assistantDown,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'editor');
      const alt = await answer('assistant_unavailable', () => ai.altText(request.body));
      return { alt: alt.slice(0, 250) };
    },
  );

  app.post(
    '/projects/:projectId/assistant/clean-text',
    {
      schema: {
        tags: ['assistant'],
        operationId: 'cleanText',
        summary:
          "Put punctuation and capitals into dictated text, keeping the author's words (B22)",
        description: `Editors and the owner.${rulesNote}`,
        params: projectParamsSchema,
        body: cleanTextRequestSchema,
        response: {
          200: cleanTextSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          503: assistantDown,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'editor');
      const text = await answer('assistant_unavailable', () => ai.cleanText(request.body));
      return { text };
    },
  );
};
