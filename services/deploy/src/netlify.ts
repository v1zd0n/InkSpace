import { checkFiles, sha1, toBytes } from './files.js';
import { DeployError, type DeployAdapter } from './types.js';

export interface NetlifyOptions {
  /** A personal access token (from `.env`, never in the code). */
  token: string;
  /** The Netlify site the deploys go to. */
  siteId: string;
  apiUrl?: string;
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof globalThis.fetch;
  /** How long to wait between status checks, and how many checks at most. */
  pollMs?: number;
  maxPolls?: number;
}

interface NetlifyDeploy {
  id: string;
  state: string;
  required?: string[];
  ssl_url?: string;
  url?: string;
  error_message?: string | null;
}

/**
 * Netlify's file digest deploy: send the list of paths with their SHA-1, upload only the
 * contents Netlify does not have yet, then wait until the deploy is `ready`.
 */
export function netlifyAdapter(options: NetlifyOptions): DeployAdapter {
  if (!options.token) throw new Error('Netlify needs an access token.');
  if (!options.siteId) throw new Error('Netlify needs a site id.');
  const api = options.apiUrl ?? 'https://api.netlify.com/api/v1';
  const fetch = options.fetch ?? globalThis.fetch;
  const pollMs = options.pollMs ?? 1000;
  const maxPolls = options.maxPolls ?? 120;

  async function call<T>(
    method: string,
    path: string,
    body?: string | Uint8Array<ArrayBuffer>,
    type?: string,
  ) {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${options.token}`,
        ...(type ? { 'content-type': type } : {}),
      },
      body,
    });
    if (!response.ok) {
      throw new DeployError('host_failed', `Netlify answered ${response.status} to ${path}`);
    }
    return (await response.json()) as T;
  }

  return {
    name: 'netlify',
    async deploy({ files }) {
      checkFiles(files);
      const digests: Record<string, string> = {};
      const pathOfSha = new Map<string, string>();
      for (const [path, contents] of files) {
        const sha = sha1(contents);
        digests[`/${path}`] = sha;
        if (!pathOfSha.has(sha)) pathOfSha.set(sha, path);
      }

      const created = await call<NetlifyDeploy>(
        'POST',
        `/sites/${encodeURIComponent(options.siteId)}/deploys`,
        JSON.stringify({ files: digests }),
        'application/json',
      );

      for (const sha of new Set(created.required ?? [])) {
        const path = pathOfSha.get(sha);
        if (path === undefined) continue;
        await call(
          'PUT',
          `/deploys/${created.id}/files/${path.split('/').map(encodeURIComponent).join('/')}`,
          toBytes(files.get(path)!) as Uint8Array<ArrayBuffer>,
          'application/octet-stream',
        );
      }

      for (let poll = 0; poll < maxPolls; poll++) {
        const deploy = await call<NetlifyDeploy>('GET', `/deploys/${created.id}`);
        if (deploy.state === 'ready') {
          const url = deploy.ssl_url ?? deploy.url ?? null;
          return {
            adapter: 'netlify',
            id: deploy.id,
            url: url && (url.endsWith('/') ? url : `${url}/`),
            fileCount: files.size,
          };
        }
        if (deploy.state === 'error') {
          throw new DeployError(
            'host_failed',
            `Netlify: ${deploy.error_message ?? 'deploy failed'}`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
      throw new DeployError('timeout', 'Netlify did not finish the deploy in time.');
    },
  };
}
