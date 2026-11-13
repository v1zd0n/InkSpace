import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireUser } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import {
  media,
  pages,
  pageVersions,
  posts,
  projects,
  projectMembers,
  siteModules,
} from '../db/schema.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { getProject } from '../projects/projects.js';
import type { FileStorage } from '../media/storage.js';

/** Replace exact stored image URLs recursively, including post bodies and section drawings. */
export function remapMedia<T>(value: T, urls: ReadonlyMap<string, string>): T {
  if (typeof value === 'string')
    return value
      .split(/(\s+|\|)/)
      .map((part) => urls.get(part) ?? part)
      .join('') as T;
  if (Array.isArray(value)) return value.map((item) => remapMedia(item, urls)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, remapMedia(item, urls)]),
    ) as T;
  return value;
}

/**
 * A copy of a project for `userId`, its owner: pages, pictures (copied, with new names), posts
 * as drafts and modules, in one transaction. `isTemplate` makes it a template ("Моите шаблони")
 * instead of a site. Answers the new project's id.
 */
export async function copyProject(
  db: Database,
  storage: FileStorage,
  userId: string,
  sourceId: string,
  name: string,
  { isTemplate = false }: { isTemplate?: boolean } = {},
): Promise<string> {
  await requireRole(db, userId, sourceId, 'editor');
  const projectId = randomUUID();
  const written: string[] = [];
  const urls = new Map<string, string>();
  try {
    await storage.ensureReady();
    await db.transaction(async (tx) => {
      const [source] = await tx
        .select()
        .from(projects)
        .where(eq(projects.id, sourceId))
        .for('update');
      if (!source) throw new HttpError(404, 'not_found', 'Project not found');
      const sourcePages = await tx
        .select()
        .from(pages)
        .where(eq(pages.projectId, sourceId))
        .orderBy(asc(pages.id))
        .for('update');
      const sourceMedia = await tx.select().from(media).where(eq(media.projectId, sourceId));
      const copies = [];
      for (const file of sourceMedia) {
        const id = randomUUID();
        const copyFile = async (oldName: string) => {
          const name = oldName.replace(file.id, id);
          const stored = await storage.get(oldName);
          if (!stored) throw new HttpError(409, 'missing_media', 'A picture is missing');
          await storage.put(name, stored.bytes, stored.contentType);
          written.push(name);
          urls.set(`/media/${oldName}`, `/media/${name}`);
          return name;
        };
        const fileName = await copyFile(file.fileName);
        for (const variant of file.variants) await copyFile(variant.url.slice('/media/'.length));
        copies.push({
          ...file,
          id,
          projectId,
          fileName,
          variants: remapMedia(file.variants, urls),
          uploadedBy: userId,
          createdAt: new Date(),
        });
      }
      await tx.insert(projects).values({
        id: projectId,
        name: name,
        settings: { ...source.settings, name: name },
        tokens: source.tokens,
        homePageId: source.homePageId,
        formRecipient: source.formRecipient,
        isTemplate,
      });
      await tx.insert(projectMembers).values({ projectId, userId, role: 'owner' });
      if (copies.length) await tx.insert(media).values(copies);
      for (const page of sourcePages) {
        await tx.insert(pages).values({
          projectId,
          id: page.id,
          document: remapMedia(page.document, urls),
          position: page.position,
        });
        await tx.insert(pageVersions).values({
          projectId,
          pageId: page.id,
          version: 0,
          kind: 'create',
          operations: [],
          inverses: [],
          authorId: userId,
        });
      }
      const articles = await tx.select().from(posts).where(eq(posts.projectId, sourceId));
      for (const post of articles)
        await tx.insert(posts).values({
          ...post,
          id: randomUUID(),
          projectId,
          body: remapMedia(post.body, urls),
          authorId: userId,
          version: 1,
          status: 'draft',
          publishAt: null,
          publishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      const modules = await tx
        .select()
        .from(siteModules)
        .where(eq(siteModules.projectId, sourceId));
      for (const module of modules) await tx.insert(siteModules).values({ ...module, projectId });
    });
    return projectId;
  } catch (error) {
    await storage.delete(written).catch(() => undefined);
    throw error;
  }
}

export const duplicateRoutes: FastifyPluginAsyncZod<{
  db: Database;
  storage: FileStorage;
}> = async (app, { db, storage }) => {
  app.post(
    '/projects/:projectId/duplicate',
    {
      schema: {
        params: z.object({ projectId: z.uuid() }),
        body: z.object({ name: z.string().trim().min(1).max(80) }),
      },
    },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const projectId = await copyProject(
        db,
        storage,
        user.id,
        request.params.projectId,
        request.body.name,
      );
      return reply.code(201).send(await getProject(db, user.id, projectId));
    },
  );
};
