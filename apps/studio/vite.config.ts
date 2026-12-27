import { readFile, rm } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Site } from '@ssb/schema';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { register } from 'tsx/esm/api';
import { loadEnv, type Plugin, type PreviewServer, type ViteDevServer } from 'vite';
import { WebSocketServer } from 'ws';
import { defineConfig } from 'vitest/config';

import type { createDrawingHandler as DrawingHandlerFactory } from '../../services/agent/src/drawing/http';

import bg from './src/i18n/locales/bg.json';
import { mediaFileName, placeholderImage } from './src/mocks/media';
import { mockMissingHeader } from './src/mocks/mockRecovery';
import { realApiTarget } from './src/mocks/realApi';
import { createHub, type HubClient } from './src/mocks/realtime/hub';
import { createMockSupabase } from './src/mocks/supabase/index';
import { isRoomMember } from './src/mocks/supabase/rooms';
import { fontPreloadTags } from './src/seo/fontPreloads';
import { publicOrigin, robotsTxt, sitemapPaths, sitemapXml, withSeoHead } from './src/seo/files';
import { standInPath } from './src/supabase/standIn';
import { readToken } from './src/supabase/token';

/** The snail starts with Studio; API keys stay in Vite's Node process, outside the client. */
function drawingAssistant(env: Record<string, string>): Plugin {
  const attach = async (server: ViteDevServer | PreviewServer) => {
    // Workspace packages export TypeScript with .js ESM specifiers. Load the server through
    // its own scoped TS loader, rather than relying on Node's partial native TS resolution.
    const files = new Set<string>();
    const loader = register({
      namespace: `ssb-snail-${crypto.randomUUID()}`,
      onImport: (url) => {
        if (url.startsWith('file:') && !url.includes('node_modules')) files.add(fileURLToPath(url));
      },
    });
    const { createDrawingHandler } = (await loader.import(
      '../../services/agent/src/drawing/http.ts',
      import.meta.url,
    )) as { createDrawingHandler: typeof DrawingHandlerFactory };
    server.httpServer?.once('close', () => {
      void loader.unregister();
    });
    if ('watcher' in server) {
      server.watcher.add([...files]);
      const changed = (file: string) => {
        if (files.has(file)) void server.restart();
      };
      server.watcher.on('change', changed);
      server.httpServer?.once('close', () => server.watcher.off('change', changed));
    }
    server.middlewares.use(
      '/__assistant',
      createDrawingHandler({
        env,
        prefix: '',
        sameOrigin: true,
      }),
    );
  };
  return {
    name: 'ssb-drawing-assistant',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

/**
 * During `vite dev` only: pictures for /media/* until B4 exists. Pictures uploaded through the
 * mock API (paintings, photos of posts) are kept here in memory, so the sandboxed preview can
 * show them by a short address; every other name gets a stand-in landscape (the sample pages).
 */
/** Pictures uploaded through the mock API, by file name (shared with the demo sites). */
const mockUploads = new Map<string, { type: string; bytes: Buffer }>();

/** A picture under /media in demo mode: an upload, else a stand-in landscape. */
function sendMockMedia(url: string, response: ServerResponse): void {
  const name = mediaFileName(url);
  if (!name) {
    response.statusCode = 404;
    response.end();
    return;
  }
  const upload = mockUploads.get(name);
  response.setHeader('content-type', upload?.type ?? 'image/svg+xml');
  response.end(upload?.bytes ?? placeholderImage(name));
}

function mockMedia(): Plugin {
  const uploads = mockUploads;
  const extensions: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  return {
    name: 'ssb-mock-media',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__mock-media', (request, response) => {
        const type = request.headers['content-type'] ?? '';
        const extension = extensions[type];
        if (request.method !== 'POST' || !extension) {
          response.statusCode = 400;
          response.end();
          return;
        }
        const chunks: Buffer[] = [];
        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
          const name = `upload-${uploads.size + 1}-${Date.now().toString(36)}.${extension}`;
          uploads.set(name, { type, bytes: Buffer.concat(chunks) });
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify({ url: `/media/${name}` }));
        });
      });
      server.middlewares.use('/media', (request, response) => {
        sendMockMedia(request.url ?? '', response);
      });
    },
  };
}

/**
 * During `vite dev` only: an API request that reaches the dev server got past the mock API's
 * service worker (the browser stopped and restarted it). Answer it so the studio can tell: it
 * brings the mock back and asks again (src/mocks/mockRecovery.ts), instead of reading a 404 or
 * the studio's own page as the API's answer.
 */
function mockMissing(): Plugin {
  return {
    name: 'ssb-mock-missing',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', (_request, response) => {
        response.statusCode = 503;
        response.setHeader(mockMissingHeader, '1');
        response.setHeader('content-type', 'application/json');
        response.end(
          JSON.stringify({ code: 'mock_missing', message: 'The mock API is not active' }),
        );
      });
    },
  };
}

/**
 * During `vite dev` only: the stand-in Supabase at `/__supabase` (src/mocks/supabase), for the
 * studio without the project's keys and for the e2e tests (`VITE_SUPABASE_MOCK=1`). It lives in
 * the dev server, so every browser and tab shares its accounts, like a real server. Its Realtime
 * for rooms is a WebSocket at `/__together` (src/mocks/realtime/hub.ts): only a room's members
 * join its topic, as with Supabase's private channels.
 */
function mockSupabase(): Plugin {
  return {
    name: 'ssb-mock-supabase',
    apply: 'serve',
    configureServer(server) {
      const standIn = createMockSupabase();
      server.middlewares.use(standInPath, (request, response) => {
        void (async () => {
          try {
            const chunks: Buffer[] = [];
            for await (const chunk of request) chunks.push(chunk as Buffer);
            const url = new URL(
              request.originalUrl ?? request.url ?? '/',
              `http://${request.headers.host ?? 'localhost'}`,
            );
            const headers = new Headers();
            for (const [key, value] of Object.entries(request.headers)) {
              if (value !== undefined)
                headers.set(key, Array.isArray(value) ? value.join(', ') : value);
            }
            const method = request.method ?? 'GET';
            const answer = await standIn.handle(
              new Request(url, {
                method,
                headers,
                body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks),
              }),
            );
            response.statusCode = answer.status;
            answer.headers.forEach((value, key) => response.setHeader(key, value));
            response.end(Buffer.from(await answer.arrayBuffer()));
          } catch (error) {
            response.statusCode = 500;
            response.end(String(error));
          }
        })();
      });

      const hub = createHub((topic, userId) => {
        const room = /^room:([0-9a-f-]{36})$/.exec(topic)?.[1];
        return room !== undefined && isRoomMember(standIn.state, room, userId);
      });
      const sockets = new WebSocketServer({ noServer: true });
      server.httpServer?.on('upgrade', (request, socket, head) => {
        if (!request.url?.startsWith('/__together')) return;
        sockets.handleUpgrade(request, socket, head, (ws) => {
          const client: HubClient = { deliver: (message) => ws.send(JSON.stringify(message)) };
          ws.on('message', (data) => {
            let message: { type?: unknown; topic?: unknown; token?: unknown; event?: unknown };
            try {
              message = JSON.parse(String(data)) as typeof message;
            } catch {
              return;
            }
            const topic = typeof message.topic === 'string' ? message.topic : '';
            if (message.type === 'join') {
              const claims = readToken(typeof message.token === 'string' ? message.token : '');
              const ok = claims !== null && hub.join(topic, client, claims.sub);
              ws.send(JSON.stringify({ type: 'joined', topic, ok }));
            } else if (message.type === 'leave') {
              hub.leave(topic, client);
            } else if (message.type === 'send') {
              hub.send(topic, client, message.event);
            }
          });
          ws.on('close', () => hub.leaveAll(client));
        });
      });
    },
  };
}

/** Where `pnpm dev` puts and serves the sites published in demo mode (ignored by git). */
const demoSitesRoot = fileURLToPath(new URL('../../.sites/demo/', import.meta.url));
const demoSitesPort = 4000;

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/**
 * Demo mode only (`pnpm dev` with the mock API): "Публикувай" builds the site with
 * services/build, the same compiler the real API uses, and serves the folder as its own site
 * at http://127.0.0.1:4000/<projectId>/, so the published site is a real, separate website.
 */
function demoPublish(): Plugin {
  return {
    name: 'ssb-demo-publish',
    apply: 'serve',
    configureServer(server) {
      const sites = createServer((request, response) => {
        void (async () => {
          let path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
          // The sites' pictures (/media/…) are the mock API's uploads, as in the studio.
          if (path.startsWith('/media/'))
            return sendMockMedia(path.slice('/media'.length), response);
          if (path.endsWith('/')) path += 'index.html';
          const file = resolve(demoSitesRoot, `.${path}`);
          if (!file.startsWith(demoSitesRoot)) {
            response.statusCode = 403;
            return response.end();
          }
          try {
            const contents = await readFile(file);
            response.setHeader(
              'content-type',
              contentTypes[extname(file)] ?? 'application/octet-stream',
            );
            response.end(contents);
          } catch {
            // A folder without the slash, or a missing page.
            if (!extname(file)) {
              response.statusCode = 301;
              response.setHeader('location', `${path}/`);
              return response.end();
            }
            response.statusCode = 404;
            response.end('Not found');
          }
        })();
      });
      // After a restart (vite.config.ts changed) the old server may still hold the port briefly.
      let tries = 0;
      sites.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE' && tries < 20) {
          tries += 1;
          setTimeout(() => sites.listen(demoSitesPort, '127.0.0.1'), 250);
          return;
        }
        server.config.logger.warn(`demo sites: ${String(error)}`);
      });
      sites.listen(demoSitesPort, '127.0.0.1');
      server.httpServer?.on('close', () => {
        sites.close();
        sites.closeAllConnections();
      });

      server.middlewares.use('/__demo-publish', (request, response) => {
        let body = '';
        request.on('data', (chunk: Buffer) => (body += chunk.toString()));
        request.on('end', () => {
          void (async () => {
            try {
              const { id, site } = JSON.parse(body) as { id: string; site: Site };
              if (!/^[\w-]+$/.test(id)) throw new Error('bad project id');
              const build = (await server.ssrLoadModule(
                fileURLToPath(new URL('../../services/build/src/index.ts', import.meta.url)),
              )) as DemoBuild;
              const built = await build.buildSite(site);
              const folder = resolve(demoSitesRoot, id);
              await rm(folder, { recursive: true, force: true });
              await build.writeSite(built, folder);
              const pages = [...built.files.keys()].filter((path) => path.endsWith('.html'));
              const home = pages.includes('index.html')
                ? ''
                : (pages.find((path) => path !== '404.html') ?? '').replace(/index\.html$/, '');
              response.setHeader('content-type', 'application/json');
              response.end(
                JSON.stringify({ url: `http://127.0.0.1:${demoSitesPort}/${id}/${home}` }),
              );
            } catch (error) {
              response.statusCode = 500;
              response.end(String(error));
            }
          })();
        });
      });
    },
  };
}

/**
 * What search engines and link previews read (src/seo/files.ts): the head of index.html (title,
 * description, Open Graph, JSON-LD) and, in the build, robots.txt and sitemap.xml. The full
 * addresses come from VITE_PUBLIC_URL (e.g. https://inkspace.app); without it there is no
 * sitemap and the preview tags that need a full address are left out.
 */
function seo(env: Record<string, string>): Plugin {
  const origin = publicOrigin(env.VITE_PUBLIC_URL);
  return {
    name: 'ssb-seo',
    transformIndexHtml(html) {
      return withSeoHead(
        html,
        {
          name: bg.app.name,
          title: bg.landing.meta.title,
          description: bg.landing.meta.description,
          imageAlt: bg.landing.meta.imageAlt,
        },
        origin,
      );
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(origin) });
      if (origin) {
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: sitemapXml(origin, sitemapPaths()),
        });
      } else {
        this.warn('VITE_PUBLIC_URL is not set: no sitemap.xml and no og:url/og:image');
      }
    },
  };
}

interface DemoBuild {
  buildSite(site: Site): Promise<{ files: Map<string, string | Uint8Array> }>;
  writeSite(built: { files: Map<string, string | Uint8Array> }, folder: string): Promise<void>;
}

export default defineConfig(({ mode }) => {
  // One .env for the whole repository (only VITE_ variables reach the browser).
  const env = loadEnv(mode, '../..', '');
  const realApi = realApiTarget(env);
  const drawingProxy = env.AGENT_URL
    ? {
        target: env.AGENT_URL,
        rewrite: (path: string) => path.replace(/^\/__assistant/, '/assistant'),
        timeout: 300_000,
        proxyTimeout: 300_000,
      }
    : undefined;
  const drawingRoutes: Record<string, NonNullable<typeof drawingProxy>> = drawingProxy
    ? { '/__assistant': drawingProxy }
    : {};
  return {
    envDir: '../..',
    plugins: [
      react(),
      seo(env),
      // The first screen's fonts load with the page, not after the style sheet (src/seo/fontPreloads.ts).
      {
        name: 'ssb-font-preloads',
        apply: 'build',
        transformIndexHtml: (_html, ctx) => fontPreloadTags(Object.keys(ctx.bundle ?? {})),
      },
      ...(!drawingProxy && mode !== 'test' ? [drawingAssistant(env)] : []),
      // Serves the mock service worker script during `vite dev` only; production builds never get it.
      { ...msw({ mode: 'worker-only' }), apply: 'serve' },
      // With the real API, /media and /api are its own (see `server.proxy`).
      ...(realApi ? [] : [mockMedia()]),
      mockSupabase(),
      demoPublish(),
      ...(realApi ? [] : [mockMissing()]),
    ],
    server: {
      proxy: {
        ...drawingRoutes,
        ...(realApi ? { '/api': realApi, '/media': realApi } : {}),
      },
      // Transform the entry and the mock API before the first request, so a cold start is quick.
      warmup: {
        clientFiles: ['./src/main.tsx', './src/mocks/browser.ts', './src/editor/EditorPage.tsx'],
      },
    },
    preview: { proxy: drawingRoutes },
    build: {
      // The drawn icons (src/art/icons) are each small enough to be inlined, but there are many,
      // and one eager glob would put all of them into the first script as base64. As files they
      // load only when shown, and the browser keeps them.
      assetsInlineLimit: (file: string) => (file.includes('/src/art/icons/') ? false : undefined),
    },
    test: {
      // Like a browser, happy-dom prints failed requests ("GET … 401 (Unauthorized)"); many tests
      // check such failures on purpose, so those lines are expected.
      environment: 'happy-dom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      // Whole-app tests type into forms and wait for routes; slow machines need more than 5 s.
      testTimeout: 20_000,
    },
  };
});
