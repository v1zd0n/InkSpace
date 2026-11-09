import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import { media, projects } from '../db/schema.js';
import type { FileStorage } from '../media/storage.js';
import type { Publisher } from '../publishing/publish.js';
import { errors, projectParamsSchema } from '../schemas.js';
import { requireRole } from './members.js';

export interface DeleteProjectDeps {
  db: Database;
  storage: FileStorage;
  /** Where the site is online; null when publishing is not set up (nothing to take down). */
  publisher: Pick<Publisher, 'remove'> | null;
  /** Files that could not be removed are only logged: the project is gone either way. */
  warn: (line: string) => void;
}

/** The storage keys of a project's pictures: the uploads and their smaller versions. */
export function mediaKeys(rows: { fileName: string; variants: { url: string }[] }[]): string[] {
  return [
    ...new Set(
      rows.flatMap((row) => [
        row.fileName,
        ...row.variants.map((variant) => variant.url.replace(/^\/media\//, '')),
      ]),
    ),
  ];
}

/**
 * Deletes a project for good (owner only): its rows first, so it is gone at once for everyone
 * (pages, versions, posts, forms' messages, team, keys, webhooks, domain all go with it), then
 * its pictures and its published site. A file that cannot be removed is logged, not shown.
 */
export async function deleteProject(
  { db, storage, publisher, warn }: DeleteProjectDeps,
  userId: string,
  projectId: string,
): Promise<void> {
  await requireRole(db, userId, projectId, 'owner');
  const pictures = await db
    .select({ fileName: media.fileName, variants: media.variants })
    .from(media)
    .where(eq(media.projectId, projectId));
  const [project] = await db
    .delete(projects)
    .where(eq(projects.id, projectId))
    .returning({ siteName: projects.siteName });

  const keys = mediaKeys(pictures);
  if (keys.length > 0) {
    await storage
      .delete(keys)
      .catch((error: unknown) =>
        warn(`pictures of deleted project ${projectId} were not removed: ${String(error)}`),
      );
  }
  if (project?.siteName && publisher) {
    await publisher
      .remove(project.siteName)
      .catch((error: unknown) =>
        warn(
          `site ${project.siteName} of deleted project ${projectId} is still online: ${String(error)}`,
        ),
      );
  }
}

export const deleteProjectRoutes: FastifyPluginAsyncZod<DeleteProjectDeps> = async (app, deps) => {
  app.delete(
    '/projects/:projectId',
    {
      schema: {
        tags: ['projects'],
        operationId: 'deleteProject',
        summary: 'Delete a project for good, with its pages, pictures and published site',
        description:
          'Owner only. Everything of the project goes: pages with their versions, posts, ' +
          "the contact forms' messages, the team, API keys, webhooks, the own domain, the " +
          'pictures and the published site. It cannot be undone.',
        params: projectParamsSchema,
        response: {
          204: z.undefined().describe('Deleted.'),
          401: errors.unauthorized,
          403: errors.forbidden.describe('Only the owner deletes a project (`forbidden`).'),
          404: errors.notFound,
        },
      },
    },
    async (request, reply) => {
      const user = await requireUser(deps.db, request);
      await deleteProject(deps, user.id, request.params.projectId);
      return reply.code(204).send();
    },
  );
};
