import { registry, renderDocument } from '@ssb/blocks';
import { pageSlug } from '@ssb/pages';
import { operationSchema, siteOperationSchema } from '@ssb/schema';
import { delay as wait, http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl, type ProjectList, type User } from '../api/client';
import { hasErrors, validateLogin, validateRegistration } from '../auth/validation';
import { bearerToken } from '../supabase/token';
import { assistantHandlers } from './assistant';
import { blogHandlers } from './blogHandlers';
import type { MockDb } from './db';
import { describeHandlers } from './describe';
import { githubHandlers } from './githubHandlers';
import { improveHandlers } from './improve';
import { manageHandlers } from './manageHandlers';
import { photoHandlers } from './photo';
import { workspaceHandlers } from './workspace';
import { templateHandlers } from './templates';
import { storedZip } from './zip';

const saveRequestSchema = z.object({
  baseVersion: z.number().int().min(0),
  operations: z.array(operationSchema).min(1).max(500),
});

const formSettingsSchema = z.object({
  recipient: z.union([z.email().max(254), z.null()]),
});

/** The icon of the published site: a picture's file name, or null for the one made from the name. */
const siteIconSchema = z.object({ icon: z.union([z.string().min(1), z.null()]) });

const feedbackSchema = z.object({
  kind: z.literal('accessibility'),
  message: z.string().trim().min(1).max(2000),
  page: z.string().trim().max(300).nullable().catch(null),
  assistiveTech: z.string().trim().max(200).nullable().catch(null),
  email: z.union([z.email().max(254), z.null()]),
});

const saveSiteRequestSchema = z.object({
  baseVersion: z.number().int().min(0),
  operations: z.array(siteOperationSchema).min(1).max(500),
});

function errorResponse(status: number, code: string, fields?: Record<string, string>) {
  const body: ApiErrorBody = {
    code,
    message: `Mock API error: ${code}`,
    ...(fields && { fields }),
  };
  return HttpResponse.json(body, { status });
}

/** Reads a JSON object body; anything else counts as an empty body. */
async function readObject(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** An address only the mock API answers: the studio asks it to know the mock is there. */
export const mockProbePath = apiUrl('/__mock');

/** Whether an answer is the mock API's own (and not, say, the dev server's page). */
export function isMockAnswer(body: unknown): boolean {
  return typeof body === 'object' && body !== null && (body as { mock?: unknown }).mock === true;
}

export interface MockApiOptions {
  /** Response time: 'real' (100–400 ms, like a real server) in development, 0 in tests. */
  latency?: 'real' | number;
}

/** MSW handlers that behave like the API described in docs/api/openapi.yaml. */
export function createHandlers(db: MockDb, { latency = 'real' }: MockApiOptions = {}) {
  const delay = () => (latency === 0 ? Promise.resolve() : wait(latency));
  // The assistant's answer comes word by word, like a real model's.
  const pace = () => (latency === 0 ? Promise.resolve() : wait(40));

  return [
    // First for every request: who sends it, by its Supabase token (it answers nothing itself).
    http.all(apiUrl('/*'), ({ request }) => {
      db.useBearer(bearerToken(request.headers.get('authorization')));
    }),
    http.get(mockProbePath, () => HttpResponse.json({ mock: true })),
    ...workspaceHandlers(db),
    ...templateHandlers(db),
    ...manageHandlers(db, delay),
    ...githubHandlers(db, delay),
    ...assistantHandlers(db, pace),
    ...describeHandlers(db, delay),
    ...photoHandlers(db, delay),
    ...improveHandlers(db, delay),
    ...blogHandlers(db, delay),

    // Anyone may report an accessibility problem, logged in or not.
    http.post(apiUrl('/feedback'), async ({ request }) => {
      await delay();
      const body = feedbackSchema.safeParse(await readObject(request));
      if (!body.success) return errorResponse(400, 'validation_failed');
      const { id, receivedAt } = db.addFeedback({
        ...body.data,
        page: body.data.page || null,
        assistiveTech: body.data.assistiveTech || null,
      });
      return HttpResponse.json({ id, receivedAt }, { status: 201 });
    }),
    http.post(apiUrl('/auth/register'), async ({ request }) => {
      await delay();
      const body = await readObject(request);
      const account = {
        name: text(body.name),
        email: text(body.email),
        password: text(body.password),
      };

      const fields = validateRegistration(account);
      if (hasErrors(fields)) return errorResponse(400, 'validation_failed', fields);
      if (db.findUserByEmail(account.email)) return errorResponse(409, 'email_taken');

      const user = db.createUser(account);
      db.startSession(user.id);
      return HttpResponse.json<User>(user, { status: 201 });
    }),

    http.post(apiUrl('/auth/login'), async ({ request }) => {
      await delay();
      const body = await readObject(request);
      const credentials = { email: text(body.email), password: text(body.password) };

      const fields = validateLogin(credentials);
      if (hasErrors(fields)) return errorResponse(400, 'validation_failed', fields);

      const user = db.checkCredentials(credentials.email, credentials.password);
      if (!user) return errorResponse(401, 'invalid_credentials');

      db.startSession(user.id);
      return HttpResponse.json<User>(user);
    }),

    http.post(apiUrl('/auth/logout'), async () => {
      await delay();
      db.endSession();
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(apiUrl('/auth/me'), async () => {
      await delay();
      const user = db.sessionUser();
      return user ? HttpResponse.json<User>(user) : errorResponse(401, 'unauthorized');
    }),

    http.get(apiUrl('/projects'), async () => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      return HttpResponse.json<ProjectList>({ items: db.listProjects(user.id) });
    }),

    http.post(apiUrl('/projects'), async ({ request }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const name = text((await readObject(request)).name).trim();
      if (!name) return errorResponse(400, 'validation_failed', { name: 'required' });
      if (name.length > 100) return errorResponse(400, 'validation_failed', { name: 'too_long' });
      return HttpResponse.json(db.createProject(user.id, name), { status: 201 });
    }),

    http.get<{ projectId: string }>(apiUrl('/projects/:projectId'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const project = db.findProject(user.id, params.projectId);
      return project ? HttpResponse.json(project) : errorResponse(404, 'not_found');
    }),

    http.patch<{ projectId: string }>(
      apiUrl('/projects/:projectId/mark'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const body = await readObject(request);
        const marks: { favourite?: boolean; archived?: boolean } = {};
        for (const key of ['favourite', 'archived'] as const) {
          const value = body[key];
          if (value === undefined) continue;
          if (typeof value !== 'boolean') {
            return errorResponse(400, 'validation_failed', { [key]: 'invalid' });
          }
          marks[key] = value;
        }
        const project = db.markProject(user.id, params.projectId, marks);
        return project ? HttpResponse.json(project) : errorResponse(404, 'not_found');
      },
    ),

    http.delete(apiUrl('/auth/me'), async () => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      db.deleteMyData(user.id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.delete<{ projectId: string }>(apiUrl('/projects/:projectId'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      return db.deleteProject(user.id, params.projectId)
        ? new HttpResponse(null, { status: 204 })
        : errorResponse(404, 'not_found');
    }),

    http.get<{ projectId: string }>(apiUrl('/projects/:projectId/site'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const site = db.getSite(user.id, params.projectId);
      return site ? HttpResponse.json(site) : errorResponse(404, 'not_found');
    }),

    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/pages'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const body = await readObject(request);
        const title = typeof body.title === 'string' ? body.title : '';
        const copyOf = typeof body.copyOf === 'string' ? body.copyOf : undefined;
        const result = db.createPage(user.id, params.projectId, title, copyOf);
        if (result.ok) {
          return HttpResponse.json({ page: result.page, version: result.version }, { status: 201 });
        }
        if (result.reason === 'not_found') return errorResponse(404, 'not_found');
        return errorResponse(400, result.reason);
      },
    ),

    http.patch<{ projectId: string; pageId: string }>(
      apiUrl('/projects/:projectId/pages/:pageId'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const body = await readObject(request);
        const result = db.changePage(user.id, params.projectId, params.pageId, {
          ...(typeof body.title === 'string' ? { title: body.title } : {}),
          ...(typeof body.position === 'number' ? { position: body.position } : {}),
        });
        if (result.ok) return HttpResponse.json({ pages: result.pages });
        return result.reason === 'not_found'
          ? errorResponse(404, 'not_found')
          : errorResponse(400, 'validation_failed');
      },
    ),

    http.delete<{ projectId: string; pageId: string }>(
      apiUrl('/projects/:projectId/pages/:pageId'),
      async ({ params }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const result = db.deletePage(user.id, params.projectId, params.pageId);
        if (result.ok) return new HttpResponse(null, { status: 204 });
        return result.reason === 'not_found'
          ? errorResponse(404, 'not_found')
          : errorResponse(400, 'home_page');
      },
    ),

    http.get<{ projectId: string; pageId: string }>(
      apiUrl('/projects/:projectId/pages/:pageId'),
      async ({ params }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const stored = db.getPage(user.id, params.projectId, params.pageId);
        return stored ? HttpResponse.json(stored) : errorResponse(404, 'not_found');
      },
    ),

    http.post<{ projectId: string; pageId: string }>(
      apiUrl('/projects/:projectId/pages/:pageId/operations'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');

        const body = saveRequestSchema.safeParse(await readObject(request));
        if (!body.success) return errorResponse(400, 'invalid_operations');

        const { baseVersion, operations } = body.data;
        const result = db.saveOperations(
          user.id,
          params.projectId,
          params.pageId,
          baseVersion,
          operations,
        );
        if (result.ok) return HttpResponse.json({ version: result.version });
        if (result.reason === 'not_found') return errorResponse(404, 'not_found');
        if (result.reason === 'version_conflict') {
          return HttpResponse.json(
            {
              code: 'version_conflict',
              message: 'The page changed since baseVersion',
              currentVersion: result.currentVersion,
            },
            { status: 409 },
          );
        }
        return errorResponse(400, 'invalid_operations');
      },
    ),

    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/site/operations'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');

        const body = saveSiteRequestSchema.safeParse(await readObject(request));
        if (!body.success) return errorResponse(400, 'invalid_operations');

        const { baseVersion, operations } = body.data;
        const result = db.saveSiteOperations(user.id, params.projectId, baseVersion, operations);
        if (result.ok) return HttpResponse.json({ version: result.version });
        if (result.reason === 'not_found') return errorResponse(404, 'not_found');
        if (result.reason === 'version_conflict') {
          return HttpResponse.json(
            {
              code: 'version_conflict',
              message: 'The site changed since baseVersion',
              currentVersion: result.currentVersion,
            },
            { status: 409 },
          );
        }
        return errorResponse(400, 'invalid_operations');
      },
    ),

    http.get<{ projectId: string }>(
      apiUrl('/projects/:projectId/forms/settings'),
      async ({ params }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const settings = db.getFormSettings(user.id, params.projectId);
        return settings ? HttpResponse.json(settings) : errorResponse(404, 'not_found');
      },
    ),

    http.put<{ projectId: string }>(
      apiUrl('/projects/:projectId/forms/settings'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const body = await readObject(request);
        const parsed = formSettingsSchema.safeParse(body);
        if (!parsed.success)
          return errorResponse(400, 'validation_failed', { recipient: 'invalid' });
        const settings = db.saveFormSettings(user.id, params.projectId, parsed.data.recipient);
        return settings ? HttpResponse.json(settings) : errorResponse(404, 'not_found');
      },
    ),

    http.get<{ projectId: string }>(apiUrl('/projects/:projectId/icon'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const icon = db.getSiteIcon(user.id, params.projectId);
      return icon ? HttpResponse.json(icon) : errorResponse(404, 'not_found');
    }),

    // "Свали сайта": every page as the published site has it, in a ZIP named after the site.
    http.get<{ projectId: string }>(apiUrl('/projects/:projectId/export'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const site = db.getSite(user.id, params.projectId);
      if (!site) return errorResponse(404, 'not_found');
      const files: Record<string, string> = {};
      for (const summary of site.pages) {
        const stored = db.getPage(user.id, params.projectId, summary.id);
        if (!stored) continue;
        const slug = stored.page.slug;
        files[slug ? `${slug}/index.html` : 'index.html'] = renderDocument(stored.page, {
          registry,
          tokens: site.tokens,
          settings: site.settings,
          mode: 'publish',
        });
      }
      const name = pageSlug(site.settings.name, []) || 'site';
      return new HttpResponse(storedZip(files), {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': `attachment; filename="${name}.zip"`,
        },
      });
    }),

    http.put<{ projectId: string }>(
      apiUrl('/projects/:projectId/icon'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const parsed = siteIconSchema.safeParse(await readObject(request));
        if (!parsed.success) return errorResponse(400, 'validation_failed', { icon: 'invalid' });
        const icon = db.saveSiteIcon(user.id, params.projectId, parsed.data.icon);
        return icon ? HttpResponse.json(icon) : errorResponse(404, 'not_found');
      },
    ),

    http.get<{ projectId: string }>(
      apiUrl('/projects/:projectId/site-check'),
      async ({ params }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const check = db.getSiteCheck(user.id, params.projectId);
        return check === undefined ? errorResponse(404, 'not_found') : HttpResponse.json({ check });
      },
    ),

    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/site-check'),
      async ({ params }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const check = db.runSiteCheck(user.id, params.projectId);
        if (check === undefined) return errorResponse(404, 'not_found');
        return check ? HttpResponse.json(check) : errorResponse(409, 'not_published');
      },
    ),

    http.post<{ projectId: string }>(apiUrl('/projects/:projectId/publish'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      // `pnpm dev`: the dev server builds the site with services/build and serves it on its own
      // port (vite.config.ts); tests keep the stand-in address.
      let url: string | undefined;
      try {
        const site =
          import.meta.env.MODE === 'test' ? undefined : db.siteForBuild(user.id, params.projectId);
        if (site) {
          const built = await fetch('/__demo-publish', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: params.projectId, site }),
          });
          if (built.ok) url = ((await built.json()) as { url: string }).url;
        }
      } catch {
        // No dev server build: keep the stand-in address.
      }
      const published = db.publish(user.id, params.projectId, url);
      return published ? HttpResponse.json(published) : errorResponse(404, 'not_found');
    }),
  ];
}
