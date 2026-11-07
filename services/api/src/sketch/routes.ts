import fastifyMultipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { HttpError } from '../errors.js';
import { sniffImageType } from '../media/images.js';
import { requireRole } from '../projects/members.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';
import { VisionUnavailable, type VisionClient } from './vision.js';

/** The vision service refuses larger photos too; the studio sends them made smaller. */
export const maxPhotoBytes = 12 * 1024 * 1024;

const photoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const photoSketchSchema = z
  .object({
    // A `Sketch` of packages/sketch; the studio checks it against the sketch format.
    sketch: z.looseObject({
      width: z.number(),
      height: z.number(),
      strokes: z.array(z.unknown()),
    }),
    sheet: z.object({
      found: z.boolean(),
      corners: z
        .array(z.tuple([z.number(), z.number()]))
        .length(4)
        .nullable(),
    }),
    marks: z.number().int().min(0),
  })
  .meta({ id: 'PhotoSketch' });

/** Answers of the vision service that the studio understands and that are passed on as they are. */
const passedOn = new Set([400, 413, 415]);
const visionErrorSchema = z.object({ code: z.string(), message: z.string() });

const unavailable = () =>
  new HttpError(503, 'vision_unavailable', 'Reading photos does not work right now');

interface SketchOptions {
  db: Database;
  /** The vision service; without it reading photos answers 503. */
  vision: VisionClient | null;
}

/** Helpers for drawing a page: reading a photo of a paper sketch (A22). */
export const sketchRoutes: FastifyPluginAsyncZod<SketchOptions> = async (app, { db, vision }) => {
  await app.register(fastifyMultipart, {
    limits: { fileSize: maxPhotoBytes, files: 1, fields: 0, parts: 1 },
  });

  app.post(
    '/projects/:projectId/sketch/photo',
    {
      schema: {
        tags: ['sketch'],
        operationId: 'readSketchPhoto',
        summary: 'Read a photo of a paper sketch into strokes',
        description:
          'Multipart form with the photo in the field `file`. The vision service reads it; the ' +
          'strokes come back in the sketch format of packages/sketch. The photo is not stored.',
        consumes: ['multipart/form-data'],
        params: projectParamsSchema,
        response: {
          200: photoSketchSchema,
          400: errorSchema.describe(
            'No photo (`validation_failed`), or one that cannot be read (`not_an_image`).',
          ),
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          413: errorSchema.describe('Larger than 12 MB (`too_large`).'),
          415: errorSchema.describe('Not a JPEG, PNG or WebP photo (`unsupported_type`).'),
          503: errorSchema.describe('The vision service is not available (`vision_unavailable`).'),
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'editor');

      if (!request.isMultipart()) {
        throw new HttpError(400, 'validation_failed', 'Send the photo as multipart/form-data', {
          fields: { file: 'required' },
        });
      }
      let photo: Buffer;
      try {
        const part = await request.file();
        if (!part || part.fieldname !== 'file') {
          throw new HttpError(400, 'validation_failed', 'The photo must be in the field "file"', {
            fields: { file: 'required' },
          });
        }
        photo = await part.toBuffer();
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          throw new HttpError(413, 'too_large', 'The photo is larger than 12 MB');
        }
        throw error;
      }

      const contentType = sniffImageType(photo);
      if (!contentType || !photoTypes.has(contentType)) {
        throw new HttpError(415, 'unsupported_type', 'Only JPEG, PNG and WebP photos');
      }
      if (!vision) throw unavailable();

      let answer;
      try {
        answer = await vision.readPhoto(photo, contentType);
      } catch (error) {
        if (error instanceof VisionUnavailable) {
          request.log.warn({ err: error }, 'vision service unreachable');
          throw unavailable();
        }
        throw error;
      }

      if (answer.status === 200) {
        const result = photoSketchSchema.safeParse(answer.body);
        if (result.success) return result.data;
        request.log.error({ issues: result.error.issues }, 'vision service answered another shape');
        throw unavailable();
      }
      const problem = visionErrorSchema.safeParse(answer.body);
      if (passedOn.has(answer.status) && problem.success) {
        return reply.code(answer.status as 400 | 413 | 415).send(problem.data);
      }
      request.log.error({ status: answer.status }, 'vision service failed');
      throw unavailable();
    },
  );
};
