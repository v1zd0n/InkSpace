import { registry } from '@ssb/blocks';
import { createPage, validate } from '@ssb/schema';
import { http, HttpResponse } from 'msw';
import {
  entryInput,
  snapshotSchema,
  type WorkspaceEntry,
} from '../../../../services/api/src/workspace/contracts';
import { apiUrl } from '../api/client';
import type { MockDb } from './db';

export function workspaceHandlers(db: MockDb) {
  const prefix = apiUrl('/projects/:projectId/workspace');
  const fail = (status: number, code = 'not_found') => HttpResponse.json({ code }, { status });
  const read = (user: string): WorkspaceEntry[] =>
    JSON.parse(localStorage.getItem(`ssb.workspace.${user}`) ?? '[]') as WorkspaceEntry[];
  const write = (user: string, items: WorkspaceEntry[]) =>
    localStorage.setItem(`ssb.workspace.${user}`, JSON.stringify(items));
  return [
    http.get(`${prefix}/:id`, ({ params }) => {
      const user = db.sessionUser();
      if (!user || !db.workspaceState(user.id, String(params.projectId))) return fail(404);
      const item = read(user.id).find(
        (entry) => entry.projectId === params.projectId && entry.id === params.id,
      );
      return item ? HttpResponse.json(item) : fail(404);
    }),
    http.get(prefix, ({ request, params }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      const projectId = String(params.projectId);
      const state = db.workspaceState(user.id, projectId);
      if (!state) return fail(404);
      const kind = new URL(request.url).searchParams.get('kind');
      const items = read(user.id)
        .filter(
          (item) => item.kind === kind && (kind === 'section' || item.projectId === projectId),
        )
        .toReversed();
      if (kind === 'media')
        for (const file of state.media)
          if (!items.some((item) => (item.data as { url?: string }).url === file.url))
            items.push({
              id: file.id,
              projectId,
              kind: 'media',
              name: file.id,
              createdAt: new Date().toISOString(),
              data: { url: file.url, alt: '', folder: '' },
            });
      return HttpResponse.json({ items, revision: state.revision });
    }),
    http.post(prefix, async ({ request, params }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      const projectId = String(params.projectId);
      const state = db.workspaceState(user.id, projectId);
      if (!state) return fail(404);
      const input = entryInput.safeParse(await request.json());
      if (!input.success) return fail(400, 'invalid_input');
      if (
        input.data.kind === 'section' &&
        (input.data.data.type !== 'section' ||
          !validate(
            createPage({ id: 'check', title: 'Section', children: [input.data.data] }),
            registry,
          ).ok)
      )
        return fail(400, 'invalid_section');
      const items = read(user.id);
      const entry: WorkspaceEntry = {
        id: crypto.randomUUID(),
        projectId,
        ...input.data,
        data: input.data.kind === 'version' ? state.snapshot : input.data.data,
        createdAt: new Date().toISOString(),
      };
      const keep =
        input.data.kind === 'media'
          ? items.filter(
              (item) =>
                !(
                  item.projectId === projectId &&
                  item.kind === 'media' &&
                  (item.data as { url?: string }).url === (input.data.data as { url: string }).url
                ),
            )
          : items;
      try {
        write(user.id, [...keep, entry]);
      } catch {
        return fail(507, 'storage_full');
      }
      return HttpResponse.json(entry, { status: 201 });
    }),
    http.delete(`${prefix}/:id`, ({ params }) => {
      const user = db.sessionUser();
      if (!user || !db.workspaceState(user.id, String(params.projectId))) return fail(404);
      write(
        user.id,
        read(user.id).filter(
          (item) =>
            !(
              item.id === params.id &&
              (item.projectId === params.projectId || item.kind === 'section')
            ),
        ),
      );
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${prefix}/:id/restore`, async ({ request, params }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      const projectId = String(params.projectId);
      const current = db.workspaceState(user.id, projectId);
      if (!current) return fail(404);
      const body = (await request.json()) as { revision: string; backupName: string };
      const items = read(user.id);
      const entry = items.find(
        (item) => item.id === params.id && item.projectId === projectId && item.kind === 'version',
      );
      if (!entry) return fail(404);
      if (body.revision !== current.revision) return fail(409, 'version_conflict');
      const saved = snapshotSchema.parse(entry.data);
      write(user.id, [
        ...items,
        {
          id: crypto.randomUUID(),
          projectId,
          kind: 'version',
          name: body.backupName,
          createdAt: new Date().toISOString(),
          data: current.snapshot,
        },
      ]);
      if (!db.restoreWorkspace(user.id, projectId, saved, body.revision))
        return fail(409, 'version_conflict');
      return HttpResponse.json({ ok: true });
    }),
    http.post(apiUrl('/projects/:projectId/duplicate'), async ({ request, params }) => {
      const user = db.sessionUser();
      if (!user) return fail(401, 'unauthorized');
      const body = (await request.json()) as { name: string };
      if (!body.name?.trim() || body.name.length > 80) return fail(400, 'invalid_name');
      const project = db.duplicateWorkspace(user.id, String(params.projectId), body.name);
      return project ? HttpResponse.json(project, { status: 201 }) : fail(404);
    }),
  ];
}
