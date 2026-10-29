import { checkFiles, sha1, toBytes } from './files.js';
import { DeployError, type DeployAdapter } from './types.js';

export interface VercelOptions {
  /** A Vercel access token (from `.env`, never in the code). */
  token: string;
  /** The Vercel project name the deployments belong to. */
  project: string;
  /** Needed when the project belongs to a team. */
  teamId?: string;
  apiUrl?: string;
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof globalThis.fetch;
  pollMs?: number;
  maxPolls?: number;
}

interface VercelDeployment {
  id: string;
  url: string;
  readyState: string;
  errorMessage?: string;
}

interface VercelError {
  error?: { code?: string; message?: string; missing?: string[] };
}

/**
 * Vercel's REST API: ask for a deployment with the list of files and their SHA-1; Vercel
 * answers `missing_files` with the contents it has not got; upload those, ask again, then
 * wait until the deployment is `READY`.
 */
export function vercelAdapter(options: VercelOptions): DeployAdapter {
  if (!options.token) throw new Error('Vercel needs an access token.');
  if (!options.project) throw new Error('Vercel needs a project name.');
  const api = options.apiUrl ?? 'https://api.vercel.com';
  const fetch = options.fetch ?? globalThis.fetch;
  const pollMs = options.pollMs ?? 1000;
  const maxPolls = options.maxPolls ?? 120;

  const url = (path: string) => {
    const address = new URL(path, api);
    if (options.teamId) address.searchParams.set('teamId', options.teamId);
    return address.toString();
  };

  const request = (
    method: string,
    path: string,
    body?: string | Uint8Array<ArrayBuffer>,
    headers = {},
  ) =>
    fetch(url(path), {
      method,
      headers: { authorization: `Bearer ${options.token}`, ...headers },
      body,
    });

  const fail = (response: Response, what: string) =>
    new DeployError('host_failed', `Vercel answered ${response.status} to ${what}`);

  return {
    name: 'vercel',
    async deploy({ files }) {
      checkFiles(files);
      const list = [...files].map(([file, contents]) => ({
        file,
        sha: sha1(contents),
        size: toBytes(contents).byteLength,
      }));
      const pathOfSha = new Map<string, string>();
      for (const { file, sha } of list) if (!pathOfSha.has(sha)) pathOfSha.set(sha, file);

      const create = () =>
        request(
          'POST',
          '/v13/deployments',
          JSON.stringify({
            name: options.project,
            target: 'production',
            projectSettings: { framework: null },
            files: list,
          }),
          { 'content-type': 'application/json' },
        );

      let response = await create();
      if (response.status === 400) {
        const answer = (await response.json()) as VercelError;
        if (answer.error?.code !== 'missing_files') throw fail(response, 'the deployment');
        for (const sha of new Set(answer.error.missing ?? [])) {
          const file = pathOfSha.get(sha);
          if (file === undefined) continue;
          const bytes = toBytes(files.get(file)!) as Uint8Array<ArrayBuffer>;
          const upload = await request('POST', '/v2/files', bytes, {
            'content-type': 'application/octet-stream',
            'x-vercel-digest': sha,
          });
          if (!upload.ok) throw fail(upload, `the upload of ${file}`);
        }
        response = await create();
      }
      if (!response.ok) throw fail(response, 'the deployment');
      const created = (await response.json()) as VercelDeployment;

      for (let poll = 0; poll < maxPolls; poll++) {
        const check = await request('GET', `/v13/deployments/${encodeURIComponent(created.id)}`);
        if (!check.ok) throw fail(check, 'the status check');
        const deployment = (await check.json()) as VercelDeployment;
        if (deployment.readyState === 'READY') {
          return {
            adapter: 'vercel',
            id: deployment.id,
            url: `https://${deployment.url}/`,
            fileCount: files.size,
          };
        }
        if (deployment.readyState === 'ERROR' || deployment.readyState === 'CANCELED') {
          throw new DeployError(
            'host_failed',
            `Vercel: ${deployment.errorMessage ?? deployment.readyState.toLowerCase()}`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
      throw new DeployError('timeout', 'Vercel did not finish the deployment in time.');
    },
  };
}
