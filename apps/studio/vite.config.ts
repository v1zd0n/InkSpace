import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { mediaFileName, placeholderImage } from './src/mocks/media';
import { mockMissingHeader } from './src/mocks/mockRecovery';
import { createMockSupabase } from './src/mocks/supabase/index';
import { standInPath } from './src/supabase/standIn';

/**
 * During `vite dev` only: pictures for /media/* until B4 exists. Pictures uploaded through the
 * mock API (paintings, photos of posts) are kept here in memory, so the sandboxed preview can
 * show them by a short address; every other name gets a stand-in landscape (the sample pages).
 */
function mockMedia(): Plugin {
  const uploads = new Map<string, { type: string; bytes: Buffer }>();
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
        const name = mediaFileName(request.url ?? '');
        if (!name) {
          response.statusCode = 404;
          response.end();
          return;
        }
        const upload = uploads.get(name);
        if (upload) {
          response.setHeader('content-type', upload.type);
          response.end(upload.bytes);
          return;
        }
        response.setHeader('content-type', 'image/svg+xml');
        response.end(placeholderImage(name));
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
 * the dev server, so every browser and tab shares its accounts, like a real server.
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
    },
  };
}

export default defineConfig({
  // One .env for the whole repository (only VITE_ variables reach the browser).
  envDir: '../..',
  plugins: [
    react(),
    // Serves the mock service worker script during `vite dev` only; production builds never get it.
    { ...msw({ mode: 'worker-only' }), apply: 'serve' },
    mockMedia(),
    mockSupabase(),
    mockMissing(),
  ],
  server: {
    // Transform the entry and the mock API before the first request, so a cold start is quick.
    warmup: {
      clientFiles: ['./src/main.tsx', './src/mocks/browser.ts', './src/editor/EditorPage.tsx'],
    },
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
});
