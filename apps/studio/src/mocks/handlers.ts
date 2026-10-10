import { delay as wait, http, HttpResponse } from 'msw';

import { type ApiErrorBody, apiUrl, type ProjectList, type User } from '../api/client';
import { hasErrors, validateLogin, validateRegistration } from '../auth/validation';
import type { MockDb } from './db';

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

export interface MockApiOptions {
  /** Response time: 'real' (100–400 ms, like a real server) in development, 0 in tests. */
  latency?: 'real' | number;
}

/** MSW handlers that behave like the API described in docs/api/openapi.yaml. */
export function createHandlers(db: MockDb, { latency = 'real' }: MockApiOptions = {}) {
  const delay = () => (latency === 0 ? Promise.resolve() : wait(latency));

  return [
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

    http.get<{ projectId: string }>(apiUrl('/projects/:projectId'), async ({ params }) => {
      await delay();
      const user = db.sessionUser();
      if (!user) return errorResponse(401, 'unauthorized');
      const project = db.findProject(user.id, params.projectId);
      return project ? HttpResponse.json(project) : errorResponse(404, 'not_found');
    }),
  ];
}
