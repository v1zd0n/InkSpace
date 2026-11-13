import { registry } from '@ssb/blocks';
import { applyOps, createPage, validate } from '@ssb/schema';
import { replaceOperations } from '@ssb/sketch';
import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireUser } from '../auth/routes.js';
import type { Database, Executor } from '../db/client.js';
import { media, pages, pageVersions, projects, workspaceEntries } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../projects/members.js';
import { entryInput, entrySchema, snapshotSchema, workspaceKind } from './contracts.js';

const address = z.object({ projectId: z.uuid() });
const itemAddress = address.extend({ id: z.uuid() });
const asEntry = (row: typeof workspaceEntries.$inferSelect) => ({
  ...row,
  kind: workspaceKind.parse(row.kind),
  createdAt: row.createdAt.toISOString(),
});

export async function workspaceState(db: Executor, projectId: string) {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw new HttpError(404, 'not_found', 'Project not found');
  const documents = await db
    .select()
    .from(pages)
    .where(eq(pages.projectId, projectId))
    .orderBy(asc(pages.position), asc(pages.id));
  return {
    revision: JSON.stringify([project.siteVersion, ...documents.map((p) => [p.id, p.version])]),
    snapshot: {
      pages: documents.map((p) => p.document),
      tokens: project.tokens,
      settings: project.settings,
      homePageId: project.homePageId,
    },
  };
}

export const workspaceRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    '/projects/:projectId/workspace',
    {
      schema: {
        params: address,
        querystring: z.object({ kind: workspaceKind }),
        response: { 200: z.object({ items: z.array(entrySchema), revision: z.string() }) },
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      await requireRole(db, user.id, projectId, 'viewer');
      const { kind } = request.query;
      const rows = await db
        .select({
          id: workspaceEntries.id,
          projectId: workspaceEntries.projectId,
          userId: workspaceEntries.userId,
          kind: workspaceEntries.kind,
          name: workspaceEntries.name,
          createdAt: workspaceEntries.createdAt,
          data: kind === 'version' ? sql<unknown>`null` : workspaceEntries.data,
        })
        .from(workspaceEntries)
        .where(
          kind === 'section'
            ? and(eq(workspaceEntries.kind, kind), eq(workspaceEntries.userId, user.id))
            : and(eq(workspaceEntries.projectId, projectId), eq(workspaceEntries.kind, kind)),
        )
        .orderBy(desc(workspaceEntries.createdAt))
        .limit(500);
      const items = rows.map(asEntry);
      if (kind === 'media') {
        const uploads = await db
          .select()
          .from(media)
          .where(eq(media.projectId, projectId))
          .limit(1000);
        for (const file of uploads)
          if (
            !items.some((item) => (item.data as { url?: string }).url === `/media/${file.fileName}`)
          )
            items.push({
              id: file.id,
              projectId,
              kind,
              name: file.fileName,
              data: { url: `/media/${file.fileName}`, alt: '', folder: '' },
              createdAt: file.createdAt.toISOString(),
              userId: user.id,
            });
      }
      return { items, revision: (await workspaceState(db, projectId)).revision };
    },
  );
  app.get(
    '/projects/:projectId/workspace/:id',
    { schema: { params: itemAddress, response: { 200: entrySchema } } },
    async (request) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'viewer');
      const [entry] = await db
        .select()
        .from(workspaceEntries)
        .where(
          and(
            eq(workspaceEntries.projectId, request.params.projectId),
            eq(workspaceEntries.id, request.params.id),
          ),
        );
      if (!entry || (entry.kind === 'section' && entry.userId !== user.id))
        throw new HttpError(404, 'not_found', 'Item not found');
      return asEntry(entry);
    },
  );
  app.post(
    '/projects/:projectId/workspace',
    { schema: { params: address, body: entryInput, response: { 201: entrySchema } } },
    async (request, reply) => {
      const user = await requireUser(db, request);
      const { projectId } = request.params;
      await requireRole(db, user.id, projectId, 'editor');
      const input = request.body;
      if (
        input.kind === 'section' &&
        (input.data.type !== 'section' ||
          !validate(createPage({ id: 'check', title: 'Section', children: [input.data] }), registry)
            .ok)
      )
        throw new HttpError(400, 'invalid_section', 'Invalid section');
      const data =
        input.kind === 'version'
          ? await db.transaction(async (tx) => {
              await tx.select().from(projects).where(eq(projects.id, projectId)).for('update');
              await tx
                .select()
                .from(pages)
                .where(eq(pages.projectId, projectId))
                .orderBy(asc(pages.id))
                .for('update');
              return (await workspaceState(tx, projectId)).snapshot;
            })
          : input.data;
      if (input.kind === 'media' && !/^\/media\/[a-zA-Z0-9._-]+$/.test(input.data.url))
        throw new HttpError(400, 'invalid_media', 'Use an uploaded picture');
      if (input.kind === 'media') {
        // A description replaces the previous one, without changing the stored pixels.
        const existing = await db
          .select()
          .from(workspaceEntries)
          .where(
            and(eq(workspaceEntries.projectId, projectId), eq(workspaceEntries.kind, 'media')),
          );
        const previous = existing.find(
          (row) => (row.data as { url?: string }).url === input.data.url,
        );
        if (previous) {
          const [row] = await db
            .update(workspaceEntries)
            .set({ name: input.name, data })
            .where(eq(workspaceEntries.id, previous.id))
            .returning();
          return reply.code(201).send(asEntry(row!));
        }
      }
      const [row] = await db
        .insert(workspaceEntries)
        .values({ projectId, userId: user.id, name: input.name, kind: input.kind, data })
        .returning();
      return reply.code(201).send(asEntry(row!));
    },
  );
  app.delete(
    '/projects/:projectId/workspace/:id',
    { schema: { params: itemAddress } },
    async (request, reply) => {
      const user = await requireUser(db, request);
      await requireRole(db, user.id, request.params.projectId, 'editor');
      await db
        .delete(workspaceEntries)
        .where(
          and(
            eq(workspaceEntries.id, request.params.id),
            or(
              eq(workspaceEntries.projectId, request.params.projectId),
              eq(workspaceEntries.kind, 'section'),
            ),
            eq(workspaceEntries.userId, user.id),
          ),
        );
      return reply.code(204).send();
    },
  );
  app.post(
    '/projects/:projectId/workspace/:id/restore',
    {
      schema: {
        params: itemAddress,
        body: z.object({ revision: z.string(), backupName: z.string().max(120) }),
      },
    },
    async (request) => {
      const user = await requireUser(db, request);
      const { projectId, id } = request.params;
      await requireRole(db, user.id, projectId, 'editor');
      await db.transaction(async (tx) => {
        await tx.select().from(projects).where(eq(projects.id, projectId)).for('update');
        const currentPages = await tx
          .select()
          .from(pages)
          .where(eq(pages.projectId, projectId))
          .orderBy(asc(pages.id))
          .for('update');
        const current = await workspaceState(tx, projectId);
        if (current.revision !== request.body.revision)
          throw new HttpError(409, 'version_conflict', 'The site changed');
        const [entry] = await tx
          .select()
          .from(workspaceEntries)
          .where(
            and(
              eq(workspaceEntries.projectId, projectId),
              eq(workspaceEntries.id, id),
              eq(workspaceEntries.kind, 'version'),
            ),
          );
        if (!entry) throw new HttpError(404, 'not_found', 'Version not found');
        const saved = snapshotSchema.parse(entry.data);
        for (const page of saved.pages)
          if (!validate(page, registry).ok)
            throw new HttpError(400, 'invalid_snapshot', 'Invalid page');
        await tx.insert(workspaceEntries).values({
          projectId,
          userId: user.id,
          kind: 'version',
          name: request.body.backupName,
          data: current.snapshot,
        });
        for (const previous of currentPages)
          if (!saved.pages.some((p) => p.id === previous.id))
            await tx
              .delete(pages)
              .where(and(eq(pages.projectId, projectId), eq(pages.id, previous.id)));
        for (const [position, page] of saved.pages.entries()) {
          const previous = currentPages.find((p) => p.id === page.id);
          if (previous) {
            const operations = replaceOperations(previous.document, page.root.children);
            const applied = applyOps(previous.document, operations);
            const document = { ...page, root: applied.page.root };
            await tx
              .update(pages)
              .set({ document, position, version: previous.version + 1, updatedAt: new Date() })
              .where(and(eq(pages.projectId, projectId), eq(pages.id, page.id)));
            await tx.insert(pageVersions).values({
              projectId,
              pageId: page.id,
              version: previous.version + 1,
              kind: 'edit',
              operations,
              inverses: applied.inverses,
              authorId: user.id,
              seo: { before: previous.document.seo, after: page.seo },
            });
          } else {
            await tx.insert(pages).values({ projectId, id: page.id, document: page, position });
            await tx.insert(pageVersions).values({
              projectId,
              pageId: page.id,
              version: 0,
              kind: 'create',
              operations: [],
              inverses: [],
              authorId: user.id,
            });
          }
        }
        await tx
          .update(projects)
          .set({
            tokens: saved.tokens,
            settings: saved.settings,
            name: saved.settings.name,
            homePageId: saved.homePageId,
            siteVersion:
              (await tx.select().from(projects).where(eq(projects.id, projectId)))[0]!.siteVersion +
              1,
            updatedAt: new Date(),
          })
          .where(eq(projects.id, projectId));
      });
      return { ok: true };
    },
  );
};
