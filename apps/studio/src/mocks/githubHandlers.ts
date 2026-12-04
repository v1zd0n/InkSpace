import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl, type Schemas } from '../api/client';
import type { MockDb } from './db';
import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { standInTokenScopes } from './githubStandIn';

/**
 * "Създай GitHub репо" of the mock API (docs/api/openapi.yaml 0.17.0): nothing goes to GitHub.
 * The stand-in GitHub token says which scopes it has (./githubStandIn.ts); every account
 * already has a repository named `portfolio`, so a taken name can be tried. The repository of a
 * project is kept in the browser. A private repository gets no Pages, as on GitHub's free plan.
 */

const owner = 'github-artist';

/** The name every stand-in GitHub account has already. */
export const takenRepositoryName = 'portfolio';

const bodySchema = z.object({
  token: z.string().min(1),
  name: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/),
  private: z.boolean().default(false),
  pages: z.boolean().default(false),
  licence: z.enum(['mit', 'apache-2.0', 'gpl-3.0', 'cc0-1.0']).default('mit'),
  push: z.enum(['auto', 'publish', 'manual']).default('auto'),
});

type Linked = Schemas['LinkedGitHubRepository'];

const linkedKey = 'ssb.mock.github';

/** The repositories of the projects, by project. */
function readLinked(): Record<string, Linked> {
  try {
    return JSON.parse(readStorage(safeLocalStorage(), linkedKey) ?? '{}') as Record<string, Linked>;
  } catch {
    return {};
  }
}

function writeLinked(projectId: string, linked: Linked | null): void {
  const all = readLinked();
  if (linked) all[projectId] = linked;
  else delete all[projectId];
  writeStorage(safeLocalStorage(), linkedKey, JSON.stringify(all));
}

/** A made-up commit id, 40 hex digits like git's. */
const commitId = () => crypto.randomUUID().replaceAll('-', '').padEnd(40, '0');

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

export function githubHandlers(db: MockDb, delay: () => Promise<void>) {
  const made = new Map<string, Set<string>>();

  const path = '/projects/:projectId/github-repository';

  /** The project for someone whose role is enough, or the answer that refuses. */
  const projectFor = (projectId: string, change: boolean) => {
    const user = db.sessionUser();
    if (!user) return errorResponse(401, 'unauthorized');
    const project = db.findProject(user.id, projectId);
    if (!project) return errorResponse(404, 'not_found');
    if (change && project.role === 'viewer') return errorResponse(403, 'forbidden');
    return project;
  };

  return [
    http.get<{ projectId: string }>(apiUrl(path), async ({ params }) => {
      await delay();
      const project = projectFor(params.projectId, false);
      if (project instanceof Response) return project;
      return HttpResponse.json({ repository: readLinked()[project.id] ?? null });
    }),

    http.patch<{ projectId: string }>(apiUrl(path), async ({ params, request }) => {
      await delay();
      const project = projectFor(params.projectId, true);
      if (project instanceof Response) return project;
      const linked = readLinked()[project.id];
      if (!linked) return errorResponse(404, 'github_not_linked');
      const parsed = z
        .object({ push: bodySchema.shape.push })
        .safeParse(await request.json().catch(() => ({})));
      if (!parsed.success) return errorResponse(400, 'validation_failed');
      const next = { ...linked, push: parsed.data.push };
      writeLinked(project.id, next);
      return HttpResponse.json(next);
    }),

    http.delete<{ projectId: string }>(apiUrl(path), async ({ params }) => {
      await delay();
      const project = projectFor(params.projectId, true);
      if (project instanceof Response) return project;
      writeLinked(project.id, null);
      return new HttpResponse(null, { status: 204 });
    }),

    http.post<{ projectId: string }>(apiUrl(`${path}/push`), async ({ params, request }) => {
      await delay();
      const project = projectFor(params.projectId, true);
      if (project instanceof Response) return project;
      const linked = readLinked()[project.id];
      if (!linked) return errorResponse(404, 'github_not_linked');
      const { token } = (await request.json().catch(() => ({}))) as { token?: string };
      const scopes = standInTokenScopes(token ?? '');
      if (!scopes) return errorResponse(422, 'github_token_invalid');
      if (!scopes.includes('repo') && (linked.private || !scopes.includes('public_repo'))) {
        return errorResponse(403, 'github_forbidden');
      }
      const changed = project.updatedAt > linked.pushedAt;
      const repository: Linked = {
        ...linked,
        lastCommit: changed ? commitId() : linked.lastCommit,
        pushedAt: new Date().toISOString(),
      };
      writeLinked(project.id, repository);
      return HttpResponse.json({
        repository,
        changed,
        commitUrl: `${linked.url}/commit/${repository.lastCommit}`,
        files: { added: 0, changed: changed ? 1 : 0, removed: 0 },
      });
    }),

    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/github-repository'),
      async ({ params, request }) => {
        await delay();
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const project = db.findProject(user.id, params.projectId);
        if (!project) return errorResponse(404, 'not_found');
        if (project.role === 'viewer') return errorResponse(403, 'forbidden');
        const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) return errorResponse(400, 'validation_failed');
        const input = parsed.data;
        if (readLinked()[project.id]) return errorResponse(409, 'github_already_linked');

        const scopes = standInTokenScopes(input.token);
        if (!scopes) return errorResponse(422, 'github_token_invalid');
        const allowed =
          scopes.includes('repo') || (!input.private && scopes.includes('public_repo'));
        if (!allowed) return errorResponse(403, 'github_forbidden');
        if (input.name.toLowerCase().endsWith('.git') || /^\.\.?$/.test(input.name)) {
          return errorResponse(400, 'github_bad_name');
        }
        const names = made.get(user.id) ?? new Set([takenRepositoryName]);
        made.set(user.id, names);
        if (names.has(input.name.toLowerCase())) return errorResponse(409, 'github_name_taken');
        names.add(input.name.toLowerCase());

        const pagesFailed = input.pages && input.private;
        const linked: Linked = {
          fullName: `${owner}/${input.name}`,
          url: `https://github.com/${owner}/${input.name}`,
          branch: 'main',
          private: input.private,
          pagesUrl:
            input.pages && !pagesFailed ? `https://${owner}.github.io/${input.name}/` : null,
          licence: input.licence,
          push: input.push,
          lastCommit: commitId(),
          pushedAt: new Date().toISOString(),
        };
        writeLinked(project.id, linked);
        return HttpResponse.json({ ...linked, pagesFailed, fileCount: project.pageCount + 4 });
      },
    ),
  ];
}
