import { create } from 'zustand';

import {
  getGitHubRepository,
  type GitHubPush,
  type LinkedGitHubRepository,
  pushToGitHub,
} from '../api/projects';
import { useSessionStore } from '../session/sessionStore';
import {
  forgetGitHubToken,
  type GitHubConnection,
  scopesAllow,
  storedGitHubToken,
} from '../supabase/github';
import { type GitHubProblem, needsPermission, problemOf } from './problems';

/**
 * Where the site's changes are on their way to GitHub. `waiting`: a change waits for the pause;
 * `unsent`: there are changes, but GitHub must be connected first.
 */
export type PushState = 'idle' | 'waiting' | 'pushing' | 'failed' | 'unsent';

interface GitHubState {
  projectId: string | null;
  /** undefined while it is not known yet; null when the project has none. */
  repository: LinkedGitHubRepository | null | undefined;
  /** GitHub's permission of this tab, or null. */
  connection: GitHubConnection | null;
  state: PushState;
  problem: GitHubProblem | null;
  /** The repository was just made, but GitHub did not turn its Pages on. */
  pagesFailed: boolean;
  /** Whether the dialog of the editor is open. */
  open: boolean;
}

const start: GitHubState = {
  projectId: null,
  repository: undefined,
  connection: null,
  state: 'idle',
  problem: null,
  pagesFailed: false,
  open: false,
};

export const useGitHub = create<GitHubState>()(() => start);

/** The pause after the last saved change before it goes to GitHub by itself (ms). */
export const autoPushDelay = 20_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let again = false;

const isOpen = (projectId: string) => useGitHub.getState().projectId === projectId;

/** Forgets what waits for the pause. */
export function cancelPush(): void {
  clearTimeout(timer);
  timer = undefined;
  again = false;
}

/** Back to the beginning (tests, sign-out). */
export function resetGitHub(): void {
  cancelPush();
  useGitHub.setState(start);
}

/** Reads GitHub's permission of this tab again (after connecting, or when it was refused). */
export function refreshConnection(): GitHubConnection | null {
  const userId = useSessionStore.getState().user?.id;
  const connection = userId ? storedGitHubToken(userId) : null;
  useGitHub.setState({ connection });
  return connection;
}

/** The project's repository, read again; nothing of another project stays. */
export async function loadGitHub(projectId: string): Promise<void> {
  if (!isOpen(projectId)) {
    cancelPush();
    useGitHub.setState({ ...start, open: useGitHub.getState().open, projectId });
  }
  refreshConnection();
  try {
    const repository = await getGitHubRepository(projectId);
    if (isOpen(projectId)) useGitHub.setState({ repository });
  } catch {
    // Not known: the editor works without it; making one says if there is one already.
    if (isOpen(projectId) && useGitHub.getState().repository === undefined) {
      useGitHub.setState({ repository: null });
    }
  }
}

/** Sends the changes after the pause; a new change starts the pause again. */
export function schedulePush(projectId: string, delay = autoPushDelay): void {
  const { repository, state } = useGitHub.getState();
  if (!isOpen(projectId) || !repository) return;
  clearTimeout(timer);
  timer = undefined;
  const connection = refreshConnection();
  if (!connection || !scopesAllow(connection.scopes, repository.private)) {
    useGitHub.setState({ state: 'unsent' });
    return;
  }
  if (state !== 'pushing') useGitHub.setState({ state: 'waiting' });
  timer = setTimeout(() => void push(projectId), delay);
}

/** Sends now what waits for the pause, if anything does. */
export function flushPush(projectId: string): void {
  if (timer !== undefined && isOpen(projectId)) void push(projectId);
}

/**
 * Sends the site as it is saved to its repository. Answers what was sent, or null when it could
 * not be (the store says why). A push asked for while another is on its way goes right after it.
 */
export async function push(projectId: string): Promise<GitHubPush | null> {
  clearTimeout(timer);
  timer = undefined;
  const { repository, state } = useGitHub.getState();
  if (!isOpen(projectId) || !repository) return null;
  if (state === 'pushing') {
    again = true;
    return null;
  }
  const connection = refreshConnection();
  if (!connection || !scopesAllow(connection.scopes, repository.private)) {
    useGitHub.setState({ state: 'unsent', problem: null });
    return null;
  }
  useGitHub.setState({ state: 'pushing', problem: null });
  let sent: GitHubPush | null = null;
  try {
    sent = await pushToGitHub(projectId, connection.token);
    if (isOpen(projectId)) {
      // When to push may have been chosen meanwhile: that choice stays.
      const mode = useGitHub.getState().repository?.push ?? sent.repository.push;
      useGitHub.setState({
        state: timer === undefined ? 'idle' : 'waiting',
        repository: { ...sent.repository, push: mode },
      });
    }
  } catch (error) {
    const found = problemOf(error);
    if (needsPermission(found)) {
      forgetGitHubToken();
      refreshConnection();
    }
    if (isOpen(projectId)) {
      useGitHub.setState({ state: 'failed', problem: found === 'failed' ? 'pushFailed' : found });
    }
  }
  if (again && isOpen(projectId)) {
    again = false;
    return push(projectId);
  }
  return sent;
}

/** After a publication (or a post that went online): sends it, unless only the button does. */
export async function pushAfterPublish(projectId: string): Promise<void> {
  if (!isOpen(projectId)) await loadGitHub(projectId);
  const { repository } = useGitHub.getState();
  if (repository && repository.push !== 'manual') await push(projectId);
}
