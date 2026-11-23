import { DeployError } from './types.js';

export interface GitHubClientOptions {
  /** A GitHub token: the server's (from `.env`) or the signed-in person's OAuth token. */
  token: string;
  apiUrl?: string;
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof globalThis.fetch;
}

export type GitHubCall = (method: string, path: string, body?: unknown) => Promise<Response>;

/**
 * Calls of GitHub's REST API with a token. A request that never reaches GitHub (no network,
 * DNS) is `network`; the answer itself is left to the caller. The token is sent only in the
 * `authorization` header and never put in an error.
 */
export function githubCall(options: GitHubClientOptions): GitHubCall {
  if (!options.token) throw new Error('GitHub needs an access token.');
  const api = options.apiUrl ?? 'https://api.github.com';
  const fetch = options.fetch ?? globalThis.fetch;
  return async (method, path, body) => {
    try {
      return await fetch(new URL(path, api).toString(), {
        method,
        headers: {
          authorization: `Bearer ${options.token}`,
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new DeployError('network', `GitHub could not be reached (${method} ${path})`);
    }
  };
}

/** What a failed answer of GitHub means: a refused token, no permission, or something else. */
export function githubFailure(response: Response, what: string): DeployError {
  const message = `GitHub answered ${response.status} to ${what}`;
  if (response.status === 401) return new DeployError('unauthorized', message);
  if (response.status === 403) return new DeployError('forbidden', message);
  return new DeployError('host_failed', message);
}

/** The JSON of a successful answer; a failed one is a `DeployError` (see `githubFailure`). */
export async function githubAnswer<T>(response: Response, what: string): Promise<T> {
  if (!response.ok) throw githubFailure(response, what);
  return (await response.json()) as T;
}
