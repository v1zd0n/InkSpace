import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

import { createMockDb } from '../mocks/db';
import { createHandlers } from '../mocks/handlers';
import { createMockSupabase } from '../mocks/supabase';
import { standInPath } from '../supabase/standIn';

/** The mock API for tests: the same handlers as in development, with data kept in memory. */
export const mockDb = createMockDb();

/** The stand-in Supabase for tests: accounts, profiles and files, in memory. */
export const mockSupabase = createMockSupabase();

export const server = setupServer(
  http.get('*/__assistant/status', () =>
    HttpResponse.json({
      state: 'ollama-offline',
      provider: 'ollama',
      model: 'qwen3.5:4b',
    }),
  ),
  http.all(`*${standInPath}/*`, ({ request }) => mockSupabase.handle(request)),
  // The pictures of the templates, which the dev server gives in the browser: the first bytes
  // of a WebP file stand in for them.
  http.get(
    '*/templates/art/:file',
    () =>
      new HttpResponse(
        new Uint8Array([82, 73, 70, 70, 26, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76]),
        {
          headers: { 'Content-Type': 'image/webp' },
        },
      ),
  ),
  ...createHandlers(mockDb, { latency: 0 }),
);
