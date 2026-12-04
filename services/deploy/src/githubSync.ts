import { checkFiles, toBytes } from './files.js';
import { githubAnswer, githubCall, type GitHubClientOptions, githubFailure } from './github.js';
import { gitBlobSha, repositoryPattern } from './githubPages.js';
import { DeployError, type SiteFiles } from './types.js';

/**
 * The list of the files InkSpace wrote, kept in the repository itself. A file of the list the
 * site no longer has is removed; every other file (LICENSE, a workflow, notes) belongs to the
 * people and is never touched.
 */
export const manifestPath = '.inkspace/files.json';

/** InkSpace's part of the README; what people write outside the marks stays. */
export const readmeStart = '<!-- inkspace:start -->';
export const readmeEnd = '<!-- inkspace:end -->';

/** The README with InkSpace's part written anew; one without the marks is left alone. */
export function mergeReadme(existing: string | null, generated: string): string {
  const part = `${readmeStart}\n${generated.trim()}\n${readmeEnd}`;
  if (existing === null) return `${part}\n`;
  const start = existing.indexOf(readmeStart);
  const end = existing.indexOf(readmeEnd);
  if (start < 0 || end < start) return existing;
  return existing.slice(0, start) + part + existing.slice(end + readmeEnd.length);
}

/** The paths of a manifest; an unreadable one is as none. */
export function manifestFiles(text: string | null): string[] {
  try {
    const value = JSON.parse(text ?? '{}') as { files?: unknown };
    return Array.isArray(value.files)
      ? value.files.filter((path): path is string => typeof path === 'string')
      : [];
  } catch {
    return [];
  }
}

/** What a push changed, by path (InkSpace's own list is not counted). */
export interface SyncChanges {
  added: string[];
  changed: string[];
  removed: string[];
}

export interface SyncOptions extends GitHubClientOptions {
  /** `owner/name`. */
  repository: string;
  branch: string;
  files: SiteFiles;
  /** InkSpace's part of README.md. */
  readme?: string;
  /** Whether the README there now is GitHub's own of a new repository, to be replaced whole. */
  replaceReadme?: boolean;
  /** The commit's message for what changed. */
  message: (changes: SyncChanges) => string;
}

export interface SyncResult {
  /** The branch's last commit now: the new one, or the one that was there. */
  commit: string;
  /** False when the repository already had exactly these files: no commit was made. */
  changed: boolean;
  changes: SyncChanges;
}

interface GitObject {
  sha: string;
}

interface GitTree {
  sha: string;
  tree: { path: string; type: string; sha: string }[];
  truncated?: boolean;
}

/** The branch moved while the commit was made: worth one more try on the new last commit. */
class BranchMoved extends Error {}

/**
 * Brings a branch of a repository to the site as it is now with one commit, through GitHub's
 * REST API (no git program): new contents are uploaded, pages that are gone are removed, the
 * files of people stay, and nothing is committed when nothing changed. Never forced: somebody
 * else's commit is built on, not lost. A repository that is gone is `repository_missing`.
 */
export async function syncGitHubRepository(options: SyncOptions): Promise<SyncResult> {
  checkFiles(options.files);
  if (!repositoryPattern.test(options.repository)) {
    throw new Error('The repository is given as "owner/name".');
  }
  try {
    return await syncOnce(options);
  } catch (error) {
    if (!(error instanceof BranchMoved)) throw error;
  }
  try {
    return await syncOnce(options);
  } catch (error) {
    if (error instanceof BranchMoved) {
      throw new DeployError('host_failed', 'The branch kept moving while the site was pushed');
    }
    throw error;
  }
}

async function syncOnce(options: SyncOptions): Promise<SyncResult> {
  const github = githubCall(options);
  const call = (method: string, path: string, body?: unknown) =>
    github(method, `/repos/${options.repository}${path}`, body);
  const branchRef = encodeURIComponent(options.branch);

  const refAnswer = await call('GET', `/git/ref/heads/${branchRef}`);
  if (refAnswer.status === 404) {
    throw new DeployError(
      'repository_missing',
      `${options.repository} or its branch ${options.branch} is not there`,
    );
  }
  const head = (await githubAnswer<{ object: GitObject }>(refAnswer, 'reading the branch')).object
    .sha;
  const commit = await githubAnswer<{ tree: GitObject }>(
    await call('GET', `/git/commits/${head}`),
    'reading the last commit',
  );
  const listing = await githubAnswer<GitTree>(
    await call('GET', `/git/trees/${commit.tree.sha}?recursive=1`),
    'reading the last files',
  );
  const there = new Map(
    listing.tree.filter((entry) => entry.type === 'blob').map((entry) => [entry.path, entry.sha]),
  );

  const readText = async (path: string): Promise<string | null> => {
    const sha = there.get(path);
    if (!sha) return null;
    const blob = await githubAnswer<{ content: string }>(
      await call('GET', `/git/blobs/${sha}`),
      `reading ${path}`,
    );
    return Buffer.from(blob.content, 'base64').toString('utf8');
  };

  const wanted = new Map(options.files);
  if (!wanted.has('.nojekyll')) wanted.set('.nojekyll', '');
  if (options.readme !== undefined) {
    const existing = options.replaceReadme ? null : await readText('README.md');
    wanted.set('README.md', mergeReadme(existing, options.readme));
  }
  const manifest = { madeWith: 'InkSpace', files: [...wanted.keys()].sort() };
  const before = manifestFiles(await readText(manifestPath));
  wanted.set(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const changes: SyncChanges = { added: [], changed: [], removed: [] };
  const entries: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = [];
  const known = new Set(there.values());
  for (const [path, contents] of wanted) {
    const sha = gitBlobSha(contents);
    const old = there.get(path);
    if (old === sha) continue;
    if (path !== manifestPath) (old ? changes.changed : changes.added).push(path);
    if (!known.has(sha)) {
      const blob = await githubAnswer<GitObject>(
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
  for (const path of before) {
    if (wanted.has(path) || !there.has(path)) continue;
    changes.removed.push(path);
    entries.push({ path, mode: '100644', type: 'blob', sha: null });
  }
  if (entries.length === 0) return { commit: head, changed: false, changes };

  const tree = await githubAnswer<GitObject>(
    await call('POST', '/git/trees', { base_tree: commit.tree.sha, tree: entries }),
    'the file tree',
  );
  const made = await githubAnswer<GitObject>(
    await call('POST', '/git/commits', {
      message: options.message(changes),
      tree: tree.sha,
      parents: [head],
    }),
    'the commit',
  );
  const moved = await call('PATCH', `/git/refs/heads/${branchRef}`, {
    sha: made.sha,
    force: false,
  });
  if (moved.status === 422) throw new BranchMoved();
  if (!moved.ok) throw githubFailure(moved, 'moving the branch');
  return { commit: made.sha, changed: true, changes };
}
