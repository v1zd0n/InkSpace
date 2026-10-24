import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { DocNode } from '../blog/posts';
import { standInAltText, standInPunctuation, type StoredPost } from './blog';
import type { MockDb } from './db';

/** The blog's requests in the mock API (docs/api/openapi.yaml 0.11.0); the data is in blog.ts. */

const docSchema: z.ZodType<DocNode> = z.lazy(() =>
  z
    .object({
      type: z.string().min(1).max(40),
      text: z.string().max(50_000).optional(),
      attrs: z.record(z.string(), z.unknown()).optional(),
      content: z.array(docSchema).max(5_000).optional(),
      marks: z
        .array(z.object({ type: z.string(), attrs: z.record(z.string(), z.unknown()).optional() }))
        .optional(),
    })
    .loose(),
);

const postInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  body: docSchema.refine((doc) => doc.type === 'doc'),
  excerpt: z.string().max(300).optional(),
  categories: z.array(z.string().trim().min(1).max(40)).max(10),
});

const mediaTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const maxMediaBytes = 8 * 1024 * 1024;

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

async function readObject(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

/**
 * Under `vite dev` the dev server keeps uploaded pictures and gives them a short /media address
 * (vite.config.ts), like the real storage will: a page keeps short addresses only, and the
 * sandboxed preview can load them. Elsewhere (tests) there is no such server: null.
 */
async function storedOnDevServer(file: Blob): Promise<string | null> {
  if (import.meta.env.MODE === 'test' || typeof window === 'undefined') return null;
  try {
    const response = await fetch('/__mock-media', {
      method: 'POST',
      headers: { 'content-type': file.type },
      body: file,
    });
    if (!response.ok) return null;
    const { url } = (await response.json()) as { url?: unknown };
    return typeof url === 'string' ? url : null;
  } catch {
    return null;
  }
}

function toDataUrl(bytes: ArrayBuffer, type: string): string {
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let index = 0; index < view.length; index += 0x8000) {
    binary += String.fromCharCode(...view.subarray(index, index + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

/** A post as the list shows it (`PostSummary`): without its text. */
const summary = (post: StoredPost) => {
  const { id, title, slug, status, categories, publishAt, publishedAt, updatedAt } = post;
  return { id, title, slug, status, categories, publishAt, publishedAt, updatedAt };
};

export function blogHandlers(db: MockDb, delay: () => Promise<unknown>) {
  type Params = { projectId: string; postId: string };
  const user = () => db.sessionUser();

  return [
    http.get<Params>(apiUrl('/projects/:projectId/posts'), async ({ params }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      const posts = db.listPosts(me.id, params.projectId);
      if (!posts) return errorResponse(404, 'not_found');
      return HttpResponse.json({ items: posts.map(summary) });
    }),

    http.post<Params>(apiUrl('/projects/:projectId/posts'), async ({ params, request }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      const input = postInputSchema.safeParse(await readObject(request));
      if (!input.success) return errorResponse(400, 'validation_failed');
      const post = db.createPost(me.id, params.projectId, input.data);
      if (!post) return errorResponse(404, 'not_found');
      return HttpResponse.json(post, { status: 201 });
    }),

    http.get<Params>(apiUrl('/projects/:projectId/posts/:postId'), async ({ params }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      const post = db.getPost(me.id, params.projectId, params.postId);
      return post ? HttpResponse.json(post) : errorResponse(404, 'not_found');
    }),

    http.put<Params>(apiUrl('/projects/:projectId/posts/:postId'), async ({ params, request }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      const input = postInputSchema
        .extend({ baseVersion: z.number().int().min(0) })
        .safeParse(await readObject(request));
      if (!input.success) return errorResponse(400, 'validation_failed');
      const { baseVersion, ...fields } = input.data;
      const result = db.savePost(me.id, params.projectId, params.postId, fields, baseVersion);
      if (result.ok) return HttpResponse.json(result.post);
      if (result.reason === 'not_found') return errorResponse(404, 'not_found');
      return HttpResponse.json(
        {
          code: 'version_conflict',
          message: 'Mock API error: version_conflict',
          currentVersion: result.currentVersion,
        },
        { status: 409 },
      );
    }),

    http.delete<Params>(apiUrl('/projects/:projectId/posts/:postId'), async ({ params }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      return db.deletePost(me.id, params.projectId, params.postId)
        ? new HttpResponse(null, { status: 204 })
        : errorResponse(404, 'not_found');
    }),

    http.post<Params>(
      apiUrl('/projects/:projectId/posts/:postId/publish'),
      async ({ params, request }) => {
        await delay();
        const me = user();
        if (!me) return errorResponse(401, 'unauthorized');
        const body = z
          .object({ at: z.iso.datetime().nullable().optional() })
          .safeParse(await readObject(request));
        if (!body.success) return errorResponse(400, 'validation_failed');
        const post = db.publishPost(me.id, params.projectId, params.postId, body.data.at ?? null);
        return post ? HttpResponse.json(post) : errorResponse(404, 'not_found');
      },
    ),

    http.post<Params>(
      apiUrl('/projects/:projectId/posts/:postId/unpublish'),
      async ({ params }) => {
        await delay();
        const me = user();
        if (!me) return errorResponse(401, 'unauthorized');
        const post = db.unpublishPost(me.id, params.projectId, params.postId);
        return post ? HttpResponse.json(post) : errorResponse(404, 'not_found');
      },
    ),

    http.post<Params>(apiUrl('/projects/:projectId/media'), async ({ params, request }) => {
      await delay();
      const me = user();
      if (!me) return errorResponse(401, 'unauthorized');
      if (!db.findProject(me.id, params.projectId)) return errorResponse(404, 'not_found');
      const file = (await request.formData().catch(() => null))?.get('file');
      if (!(file instanceof Blob)) return errorResponse(400, 'validation_failed');
      if (!mediaTypes.has(file.type)) return errorResponse(415, 'unsupported_type');
      if (file.size > maxMediaBytes) return errorResponse(413, 'too_large');
      const media = db.addMedia(me.id, params.projectId, {
        url: (await storedOnDevServer(file)) ?? toDataUrl(await file.arrayBuffer(), file.type),
        contentType: file.type,
        size: file.size,
      });
      return media ? HttpResponse.json(media, { status: 201 }) : errorResponse(404, 'not_found');
    }),

    http.post<Params>(
      apiUrl('/projects/:projectId/assistant/alt-text'),
      async ({ params, request }) => {
        await delay();
        const me = user();
        if (!me) return errorResponse(401, 'unauthorized');
        if (!db.findProject(me.id, params.projectId)) return errorResponse(404, 'not_found');
        const body = z
          .object({
            image: z.string().min(1),
            context: z.string().max(2000).default(''),
            language: z.enum(['bg', 'en']).default('bg'),
          })
          .safeParse(await readObject(request));
        if (!body.success) return errorResponse(400, 'validation_failed');
        return HttpResponse.json({ alt: standInAltText(body.data.context, body.data.language) });
      },
    ),

    http.post<Params>(
      apiUrl('/projects/:projectId/assistant/clean-text'),
      async ({ params, request }) => {
        await delay();
        const me = user();
        if (!me) return errorResponse(401, 'unauthorized');
        if (!db.findProject(me.id, params.projectId)) return errorResponse(404, 'not_found');
        const body = z
          .object({
            text: z.string().min(1).max(10_000),
            language: z.enum(['bg', 'en']).default('bg'),
          })
          .safeParse(await readObject(request));
        if (!body.success) return errorResponse(400, 'validation_failed');
        return HttpResponse.json({ text: standInPunctuation(body.data.text) });
      },
    ),
  ];
}
