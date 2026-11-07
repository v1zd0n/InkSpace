import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { errors, projectParamsSchema } from '../schemas.js';
import {
  getFormSettings,
  listForms,
  listSubmissions,
  saveFormSettings,
  submissionListLimit,
} from './forms.js';

const formSettingsSchema = z
  .object({
    recipient: z
      .email('invalid_email')
      .max(254, 'too_long')
      .nullable()
      .describe('Where the messages go; null: to the owner of the site.'),
  })
  .meta({ id: 'FormSettings' });

const formListSchema = z
  .object({
    recipient: z.string().nullable(),
    items: z.array(
      z
        .object({
          id: z.string().describe('Id of the contact-form block.'),
          pageId: z.string(),
          pageTitle: z.string(),
          submissions: z.number().int().min(0),
        })
        .meta({ id: 'FormSummary' }),
    ),
  })
  .meta({ id: 'FormList' });

const submissionListSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string(),
          formId: z.string(),
          receivedAt: z.iso.datetime({ offset: true }),
          name: z.string(),
          email: z.string(),
          message: z.string(),
        })
        .meta({ id: 'Submission' }),
    ),
  })
  .meta({ id: 'SubmissionList' });

/** The Management tab's forms: where messages go, the site's forms and their messages. */
export const formRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/forms/settings',
    {
      schema: {
        tags: ['forms'],
        operationId: 'getFormSettings',
        summary: "Where the messages of the site's forms go",
        params: projectParamsSchema,
        response: { 200: formSettingsSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return getFormSettings(db, user.id, request.params.projectId);
    },
  );

  app.put(
    '/projects/:projectId/forms/settings',
    {
      schema: {
        tags: ['forms'],
        operationId: 'saveFormSettings',
        summary: "Change where the messages of the site's forms go",
        description: 'Takes effect at once for the published site. Needs the role editor or owner.',
        params: projectParamsSchema,
        body: formSettingsSchema,
        response: {
          200: formSettingsSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return saveFormSettings(db, user.id, request.params.projectId, request.body);
    },
  );

  app.get(
    '/projects/:projectId/forms',
    {
      schema: {
        tags: ['forms'],
        operationId: 'listForms',
        summary: "The site's forms with how many messages each has",
        params: projectParamsSchema,
        response: { 200: formListSchema, 401: errors.unauthorized, 404: errors.notFound },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      return listForms(db, user.id, request.params.projectId);
    },
  );

  app.get(
    '/projects/:projectId/forms/:formId/submissions',
    {
      schema: {
        tags: ['forms'],
        operationId: 'listSubmissions',
        summary: 'Messages sent through one form, newest first',
        description: `At most ${submissionListLimit}, the newest. Needs the role editor or owner: the messages are what visitors wrote about themselves.`,
        params: projectParamsSchema.extend({ formId: z.string().min(1) }),
        response: {
          200: submissionListSchema,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
        },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, formId } = request.params;
      return { items: await listSubmissions(db, user.id, projectId, formId) };
    },
  );
};
