import fastifyMultipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { media } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { errorSchema, errors, projectParamsSchema } from '../schemas.js';
import { imageExtensions, maxUploadBytes, prepareImage, sniffImageType } from './images.js';
import type { FileStorage } from './storage.js';

export const mediaVariantSchema = z
  .object({ url: z.string(), width: z.number().int(), height: z.number().int() })
  .meta({ id: 'MediaVariant' });

export const mediaSchema = z
  .object({
    id: z.string(),
    url: z.string(),
    contentType: z.string(),
    size: z.number().int().min(0),
    width: z.number().int(),
    height: z.number().int(),
    variants: z.array(mediaVariantSchema),
  })
  .meta({ id: 'Media' });

/** File names under /media: `<id>.<ext>` for the picture, `<id>-<width>.webp` for a version. */
const fileNamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-\d{2,4})?\.(?:jpg|png|webp|gif)$/;

const mediaUrl = (name: string) => `/media/${name}`;

const tooLarge = () => new HttpError(413, 'too_large', 'The file is larger than 8 MB');

interface MediaOptions {
  db: Database;
  storage: FileStorage;
}

/** Uploading pictures (under /api) for a project. */
export const mediaRoutes: FastifyPluginAsyncZod<MediaOptions> = async (app, { db, storage }) => {
  await app.register(fastifyMultipart, {
    limits: { fileSize: maxUploadBytes, files: 1, fields: 0, parts: 1 },
  });

  app.post(
    '/projects/:projectId/media',
    {
      schema: {
        tags: ['media'],
        operationId: 'uploadMedia',
        summary: 'Upload a picture (JPEG, PNG, WebP or GIF up to 8 MB) for the site',
        description:
          'Multipart form with the picture in the field `file`. The type is read from the ' +
          'bytes, hidden data such as GPS is removed, and smaller WebP versions are made.',
        consumes: ['multipart/form-data'],
        params: projectParamsSchema,
        response: {
          201: mediaSchema,
          400: errors.validationFailed,
          401: errors.unauthorized,
          403: errors.forbidden,
          404: errors.notFound,
          413: errorSchema.describe('Larger than 8 MB (`too_large`).'),
          415: errorSchema.describe('Not a JPEG, PNG, WebP or GIF picture (`unsupported_type`).'),
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      await requireRole(db, user.id, projectId, 'editor');

      if (!request.isMultipart()) {
        throw new HttpError(400, 'validation_failed', 'Send the picture as multipart/form-data', {
          fields: { file: 'required' },
        });
      }
      let bytes: Buffer;
      try {
        const part = await request.file();
        if (!part || part.fieldname !== 'file') {
          throw new HttpError(400, 'validation_failed', 'The picture must be in the field "file"', {
            fields: { file: 'required' },
          });
        }
        bytes = await part.toBuffer();
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) throw tooLarge();
        throw error;
      }

      const contentType = sniffImageType(bytes);
      if (!contentType) {
        throw new HttpError(415, 'unsupported_type', 'Only JPEG, PNG, WebP and GIF pictures');
      }
      const image = await prepareImage(bytes, contentType).catch(() => {
        throw new HttpError(400, 'not_an_image', 'The file is not a picture that can be read');
      });

      const id = crypto.randomUUID();
      const name = `${id}.${imageExtensions[contentType]}`;
      await storage.ensureReady();
      await storage.put(name, image.bytes, contentType);
      const variants = [];
      for (const variant of image.variants) {
        const variantName = `${id}-${variant.width}.webp`;
        await storage.put(variantName, variant.bytes, variant.contentType);
        variants.push({ url: mediaUrl(variantName), width: variant.width, height: variant.height });
      }

      await db.insert(media).values({
        id,
        projectId,
        fileName: name,
        contentType,
        size: image.bytes.length,
        width: image.width,
        height: image.height,
        variants,
        uploadedBy: user.id,
      });

      return reply.code(201).send({
        id,
        url: mediaUrl(name),
        contentType,
        size: image.bytes.length,
        width: image.width,
        height: image.height,
        variants,
      });
    },
  );
};

/**
 * The stored pictures at /media/<name>, public like the sites that show them. Names are random
 * ids, so nobody can guess the pictures of a project they do not know.
 */
export const mediaFileRoutes: FastifyPluginAsyncZod<{ storage: FileStorage }> = async (
  app,
  { storage },
) => {
  app.get(
    '/media/:name',
    {
      schema: {
        hide: true,
        params: z.object({ name: z.string() }),
      },
    },
    async (request, reply) => {
      const { name } = request.params;
      const file = fileNamePattern.test(name) ? await storage.get(name) : null;
      if (!file) throw new HttpError(404, 'not_found', 'There is no such file');
      return reply
        .header('content-type', file.contentType)
        .header('cache-control', 'public, max-age=31536000, immutable')
        .header('x-content-type-options', 'nosniff')
        .send(Buffer.from(file.bytes));
    },
  );
};
