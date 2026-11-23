import { http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { MockDb } from './db';
import { standInTokenScopes } from './githubStandIn';

/**
 * "Създай GitHub репо" of the mock API (docs/api/openapi.yaml 0.16.0): nothing goes to GitHub.
 * The stand-in GitHub token says which scopes it has (./githubStandIn.ts); every account
 * already has a repository named `portfolio`, so a taken name can be tried. Repositories made
 * here are remembered while the mock runs. A private repository gets no Pages, as on GitHub's
 * free plan.
 */

const owner = 'github-artist';

/** The name every stand-in GitHub account has already. */
export const takenRepositoryName = 'portfolio';

const bodySchema = z.object({
  token: z.string().min(1),
  name: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/),
  private: z.boolean().default(false),
  pages: z.boolean().default(false),
});

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

export function githubHandlers(db: MockDb, delay: () => Promise<void>) {
  const made = new Map<string, Set<string>>();

  return [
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
        return HttpResponse.json({
          fullName: `${owner}/${input.name}`,
          url: `https://github.com/${owner}/${input.name}`,
          private: input.private,
          pagesUrl:
            input.pages && !pagesFailed ? `https://${owner}.github.io/${input.name}/` : null,
          pagesFailed,
          fileCount: project.pageCount + 4,
        });
      },
    ),
  ];
}
