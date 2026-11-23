import { createHash } from 'node:crypto';

import { gitBlobSha } from '../githubPages.js';

interface Call {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

interface TreeEntry {
  path: string;
  type: string;
  sha: string;
}

const id = (text: string) => createHash('sha1').update(text).digest('hex');

export interface FakeGitHubOptions {
  pagesOn?: boolean;
  states?: string[];
  buildError?: string;
  /** The repository of `ana` that exists (`pekarna` by default); null for none. */
  repository?: string | null;
  /** Whether the token may create repositories (true by default). */
  canCreate?: boolean;
  /** GitHub refuses to turn Pages on (a private repository on a free plan). */
  pagesRefused?: boolean;
  /** How many times the new repository's branch is not there yet. */
  firstCommitDelay?: number;
}

/**
 * A stand-in for GitHub's REST API (repositories, git data and Pages) for the account `ana`
 * with one repository (`ana/pekarna` unless told otherwise): blobs are kept by their git id
 * like the real one, commits and trees by a made-up id, and the Pages build of a new commit
 * goes through `states`. Nothing goes to the internet.
 */
export function fakeGitHub(options: FakeGitHubOptions = {}) {
  let repository = options.repository === undefined ? 'pekarna' : options.repository;
  let firstCommitDelay = options.firstCommitDelay ?? 0;
  const calls: Call[] = [];
  const blobs = new Map<string, string>();
  const trees = new Map<string, TreeEntry[]>();
  const commits = new Map<string, { tree: string; parents: string[]; message: string }>();
  const refs = new Map<string, string>();
  let pagesOn = options.pagesOn ?? false;
  let build: { commit: string; states: string[] } | null = null;

  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const full = `${url.pathname}${url.search}`;
    const inRepository = repository !== null && full.startsWith(`/repos/ana/${repository}/`);
    const path = inRepository ? full.replace(`/repos/ana/${repository}`, '') : full;
    calls.push({ method, path, body, headers });
    if (headers.authorization !== 'Bearer test-token') {
      return Response.json({ message: 'Bad credentials' }, { status: 401 });
    }
    const json = (value: unknown, status = 200) => Response.json(value, { status });
    const notFound = () => json({ message: 'Not Found' }, 404);

    if (method === 'POST' && path === '/user/repos') {
      if (options.canCreate === false) return notFound();
      const wanted = body as { name: string; private: boolean; auto_init?: boolean };
      if (wanted.name === repository) {
        return json(
          {
            message: 'Repository creation failed.',
            errors: [
              {
                resource: 'Repository',
                code: 'custom',
                field: 'name',
                message: 'name already exists on this account',
              },
            ],
          },
          422,
        );
      }
      repository = wanted.name;
      refs.clear();
      pagesOn = false;
      if (wanted.auto_init) {
        const readme = gitBlobSha('# readme');
        blobs.set(readme, '# readme');
        const entries = [{ path: 'README.md', type: 'blob', sha: readme }];
        const tree = id(JSON.stringify(entries));
        trees.set(tree, entries);
        const commit = { tree, parents: [], message: 'Initial commit' };
        const sha = id(JSON.stringify(commit));
        commits.set(sha, commit);
        refs.set('main', sha);
      }
      return json(
        {
          name: wanted.name,
          full_name: `ana/${wanted.name}`,
          html_url: `https://github.com/ana/${wanted.name}`,
          default_branch: 'main',
          private: wanted.private,
          owner: { login: 'ana' },
        },
        201,
      );
    }
    if (!inRepository) return notFound();

    let match: RegExpMatchArray | null;
    if (method === 'GET' && (match = path.match(/^\/git\/ref\/heads\/(.+)$/))) {
      if (firstCommitDelay > 0) {
        firstCommitDelay--;
        return json({ message: 'Git Repository is empty.' }, 409);
      }
      const sha = refs.get(decodeURIComponent(match[1]!));
      return sha ? json({ object: { sha } }) : notFound();
    }
    if (method === 'GET' && (match = path.match(/^\/git\/commits\/(\w+)$/))) {
      const commit = commits.get(match[1]!);
      return commit ? json({ sha: match[1], tree: { sha: commit.tree } }) : notFound();
    }
    if (method === 'GET' && (match = path.match(/^\/git\/trees\/(\w+)\?recursive=1$/))) {
      const tree = trees.get(match[1]!);
      return tree ? json({ tree, truncated: false }) : notFound();
    }
    if (method === 'POST' && path === '/git/blobs') {
      const { content } = body as { content: string };
      const bytes = Buffer.from(content, 'base64');
      const sha = gitBlobSha(new Uint8Array(bytes));
      blobs.set(sha, bytes.toString());
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/trees') {
      const entries = (body as { tree: TreeEntry[] }).tree;
      if (entries.some((entry) => !blobs.has(entry.sha))) return json({ message: 'bad sha' }, 422);
      const sha = id(JSON.stringify(entries));
      trees.set(sha, entries);
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/commits') {
      const commit = body as { tree: string; parents: string[]; message: string };
      const sha = id(JSON.stringify(commit));
      commits.set(sha, commit);
      return json({ sha }, 201);
    }
    if (method === 'POST' && path === '/git/refs') {
      const { ref, sha } = body as { ref: string; sha: string };
      refs.set(ref.replace('refs/heads/', ''), sha);
      build = pagesOn
        ? { commit: sha, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ ref, object: { sha } }, 201);
    }
    if (method === 'PATCH' && (match = path.match(/^\/git\/refs\/heads\/(.+)$/))) {
      const name = decodeURIComponent(match[1]!);
      const { sha } = body as { sha: string };
      // Without force, the new commit must have the branch's last one as its parent.
      if (!commits.get(sha)?.parents.includes(refs.get(name)!)) {
        return json({ message: 'Update is not a fast forward' }, 422);
      }
      refs.set(name, sha);
      build = pagesOn
        ? { commit: sha, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ object: { sha } });
    }
    if (method === 'GET' && path === '/pages') {
      return pagesOn ? json({ html_url: `https://ana.github.io/${repository}` }) : notFound();
    }
    if (method === 'POST' && path === '/pages') {
      if (options.pagesRefused) {
        return json({ message: 'Your current plan does not support GitHub Pages' }, 422);
      }
      pagesOn = true;
      const head = refs.get((body as { source: { branch: string } }).source.branch);
      build = head
        ? { commit: head, states: [...(options.states ?? ['building', 'built'])] }
        : null;
      return json({ html_url: `https://ana.github.io/${repository}/` }, 201);
    }
    if (method === 'GET' && path === '/pages/builds/latest') {
      if (!build) return notFound();
      const status = build.states.length > 1 ? build.states.shift()! : build.states[0]!;
      return json({
        status,
        commit: build.commit,
        error: { message: status === 'errored' ? (options.buildError ?? null) : null },
      });
    }
    return notFound();
  };

  /** The files of the branch's last commit: path → contents. */
  const published = (branch = 'gh-pages') => {
    const commit = commits.get(refs.get(branch)!)!;
    return new Map(trees.get(commit.tree)!.map((entry) => [entry.path, blobs.get(entry.sha)]));
  };

  return { calls, blobs, commits, refs, published, fetch: fetch as typeof globalThis.fetch };
}
