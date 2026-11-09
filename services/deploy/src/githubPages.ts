import { createHash } from 'node:crypto';

import { checkFiles, toBytes } from './files.js';
import { DeployError, type DeployAdapter } from './types.js';

export interface GitHubPagesOptions {
  /** A GitHub token that may write the repository's contents and Pages (from `.env`). */
  token: string;
  /** `owner/name` of the repository the site is published from. */
  repository: string;
  /** The branch GitHub Pages serves; `gh-pages` by default. */
  branch?: string;
  apiUrl?: string;
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof globalThis.fetch;
  pollMs?: number;
  maxPolls?: number;
}

/** The SHA-1 git gives a file's contents (`blob <size>\0<bytes>`), the id of a git blob. */
export function gitBlobSha(contents: string | Uint8Array): string {
  const bytes = toBytes(contents);
  return createHash('sha1').update(`blob ${bytes.byteLength}\0`).update(bytes).digest('hex');
}

const repositoryPattern = /^[\w.-]+\/[\w.-]+$/;

/** The Pages site needs no Jekyll: the files are already built, and `_`-folders must be served. */
const noJekyll = '.nojekyll';

interface GitObject {
  sha: string;
}

interface GitTree {
  tree: { path: string; type: string; sha: string }[];
  truncated?: boolean;
}

interface PagesSite {
  html_url?: string;
}

interface PagesBuild {
  status: string;
  commit?: string;
  error?: { message?: string | null };
}

/**
 * GitHub Pages through GitHub's REST API (no git program needed): the files become one commit
 * on the Pages branch whose tree has exactly the new files, so pages of the old version do not
 * stay behind. Only contents the repository has not got yet are uploaded. Pages is turned on
 * for the branch if it is not, and the deploy is ready when GitHub has built that commit.
 */
export function githubPagesAdapter(options: GitHubPagesOptions): DeployAdapter {
  if (!options.token) throw new Error('GitHub Pages needs an access token.');
  if (!repositoryPattern.test(options.repository)) {
    throw new Error('GitHub Pages needs the repository as "owner/name".');
  }
  const api = options.apiUrl ?? 'https://api.github.com';
  const branch = options.branch ?? 'gh-pages';
  const fetch = options.fetch ?? globalThis.fetch;
  const pollMs = options.pollMs ?? 2000;
  const maxPolls = options.maxPolls ?? 90;
  const repo = `/repos/${options.repository}`;

  const call = (method: string, path: string, body?: unknown) =>
    fetch(new URL(`${repo}${path}`, api).toString(), {
      method,
      headers: {
        authorization: `Bearer ${options.token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const fail = (response: Response, what: string) =>
    new DeployError('host_failed', `GitHub answered ${response.status} to ${what}`);

  /** The JSON of a successful answer; anything else is `host_failed`. */
  async function answer<T>(response: Response, what: string): Promise<T> {
    if (!response.ok) throw fail(response, what);
    return (await response.json()) as T;
  }

  /** The branch's last commit, or null before the first deploy. */
  async function head(): Promise<string | null> {
    const response = await call('GET', `/git/ref/heads/${encodeURIComponent(branch)}`);
    if (response.status === 404) return null;
    const ref = await answer<{ object: GitObject }>(response, 'reading the branch');
    return ref.object.sha;
  }

  /** The blobs the branch's last commit already has, so their contents are not sent again. */
  async function knownBlobs(commit: string): Promise<Set<string>> {
    const { tree } = await answer<{ tree: GitObject }>(
      await call('GET', `/git/commits/${commit}`),
      'reading the last commit',
    );
    const listing = await answer<GitTree>(
      await call('GET', `/git/trees/${tree.sha}?recursive=1`),
      'reading the last files',
    );
    // A truncated listing only means some contents are uploaded again.
    return new Set(listing.tree.filter((entry) => entry.type === 'blob').map((e) => e.sha));
  }

  /** The Pages site's address; Pages is turned on for the branch if it is off. */
  async function pagesUrl(): Promise<string> {
    let response = await call('GET', '/pages');
    if (response.status === 404) {
      response = await call('POST', '/pages', { source: { branch, path: '/' } });
    }
    const site = await answer<PagesSite>(response, 'turning on GitHub Pages');
    if (!site.html_url) throw new DeployError('host_failed', 'GitHub gave no Pages address');
    return site.html_url.endsWith('/') ? site.html_url : `${site.html_url}/`;
  }

  return {
    name: 'github-pages',
    async deploy({ site, files }) {
      checkFiles(files);
      const all = new Map(files);
      if (!all.has(noJekyll)) all.set(noJekyll, '');

      const parent = await head();
      const known = parent ? await knownBlobs(parent) : new Set<string>();

      const entries: { path: string; mode: '100644'; type: 'blob'; sha: string }[] = [];
      for (const [path, contents] of all) {
        const sha = gitBlobSha(contents);
        if (!known.has(sha)) {
          const blob = await answer<GitObject>(
            await call('POST', '/git/blobs', {
              content: Buffer.from(toBytes(contents)).toString('base64'),
              encoding: 'base64',
            }),
            `the upload of ${path}`,
          );
          if (blob.sha !== sha) {
            throw new DeployError('host_failed', `GitHub stored ${path} with another id`);
          }
          known.add(sha);
        }
        entries.push({ path, mode: '100644', type: 'blob', sha });
      }

      // No base tree: the commit has exactly these files.
      const tree = await answer<GitObject>(
        await call('POST', '/git/trees', { tree: entries }),
        'the file tree',
      );
      const commit = await answer<GitObject>(
        await call('POST', '/git/commits', {
          message: `Publish ${site}`,
          tree: tree.sha,
          parents: parent ? [parent] : [],
        }),
        'the commit',
      );
      await answer(
        parent
          ? await call('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, {
              sha: commit.sha,
              force: false,
            })
          : await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit.sha }),
        'moving the branch',
      );

      const url = await pagesUrl();
      for (let poll = 0; poll < maxPolls; poll++) {
        const response = await call('GET', '/pages/builds/latest');
        // No build yet right after Pages was turned on.
        if (response.status !== 404) {
          const build = await answer<PagesBuild>(response, 'the status check');
          if (build.commit === commit.sha && build.status === 'built') {
            return { adapter: 'github-pages', id: commit.sha, url, fileCount: files.size };
          }
          if (build.commit === commit.sha && build.status === 'errored') {
            throw new DeployError(
              'host_failed',
              `GitHub Pages: ${build.error?.message ?? 'the build failed'}`,
            );
          }
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
      throw new DeployError('timeout', 'GitHub Pages did not build the site in time.');
    },
  };
}
