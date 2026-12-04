import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import type { GitHubPush, LinkedGitHubRepository } from '../api/projects';
import * as projects from '../api/projects';
import { useSessionStore } from '../session/sessionStore';
import {
  autoPushDelay,
  flushPush,
  loadGitHub,
  push,
  pushAfterPublish,
  resetGitHub,
  schedulePush,
  useGitHub,
} from './githubStore';
import { needsPermission, problemOf } from './problems';

const repository: LinkedGitHubRepository = {
  fullName: 'ana/pekarna',
  url: 'https://github.com/ana/pekarna',
  branch: 'main',
  private: false,
  pagesUrl: null,
  licence: 'mit',
  push: 'auto',
  lastCommit: 'a'.repeat(40),
  pushedAt: '2026-12-01T10:00:00.000Z',
};

const sent: GitHubPush = {
  repository: { ...repository, lastCommit: 'b'.repeat(40) },
  changed: true,
  commitUrl: 'https://github.com/ana/pekarna/commit/b',
  files: { added: 0, changed: 1, removed: 0 },
};

const get = vi.spyOn(projects, 'getGitHubRepository');
const send = vi.spyOn(projects, 'pushToGitHub');
const state = () => useGitHub.getState();

function connect(scopes = ['public_repo']) {
  window.sessionStorage.setItem(
    'ssb.github',
    JSON.stringify({ userId: 'u1', token: 'gho_x', scopes }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset().mockResolvedValue(repository);
  send.mockReset().mockResolvedValue(sent);
  window.sessionStorage.clear();
  useSessionStore.setState({ user: { id: 'u1', email: 'a@b.bg', name: 'А' } });
  connect();
});

afterEach(() => {
  resetGitHub();
  vi.useRealTimers();
});

describe('loadGitHub', () => {
  it('keeps nothing of another project, and an unknown repository does not stop the editor', async () => {
    await loadGitHub('p1');
    expect(state()).toMatchObject({ projectId: 'p1', repository });
    get.mockRejectedValue(new TypeError('Failed to fetch'));
    const second = loadGitHub('p2');
    expect(state().repository).toBeUndefined();
    await second;
    expect(state()).toMatchObject({ projectId: 'p2', repository: null });
  });
});

describe('schedulePush', () => {
  it('sends once, after the pause that follows the last change', async () => {
    await loadGitHub('p1');
    schedulePush('p1');
    await vi.advanceTimersByTimeAsync(autoPushDelay - 1);
    schedulePush('p1');
    expect(state().state).toBe('waiting');
    await vi.advanceTimersByTimeAsync(autoPushDelay - 1);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledExactlyOnceWith('p1', 'gho_x');
    expect(state()).toMatchObject({ state: 'idle', repository: sent.repository });
  });

  it('sends at once when the editor is left, and only if something waits', async () => {
    await loadGitHub('p1');
    flushPush('p1');
    expect(send).not.toHaveBeenCalled();
    schedulePush('p1');
    flushPush('p1');
    expect(send).toHaveBeenCalledOnce();
  });

  it('says that changes are unsent without GitHub’s permission, or without a wide enough one', async () => {
    window.sessionStorage.clear();
    await loadGitHub('p1');
    schedulePush('p1');
    expect(state().state).toBe('unsent');
    connect(['public_repo']);
    useGitHub.setState({ repository: { ...repository, private: true } });
    schedulePush('p1');
    await vi.advanceTimersByTimeAsync(autoPushDelay);
    expect(state().state).toBe('unsent');
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing for a project that is not open', async () => {
    await loadGitHub('p1');
    schedulePush('p2');
    await vi.advanceTimersByTimeAsync(autoPushDelay);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('push', () => {
  it('sends what came while another push was on its way right after it', async () => {
    await loadGitHub('p1');
    let finish: (value: GitHubPush) => void = () => {};
    send.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const first = push('p1');
    expect(await push('p1')).toBeNull();
    expect(send).toHaveBeenCalledOnce();
    finish(sent);
    await first;
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('keeps the choice of when to push made meanwhile', async () => {
    await loadGitHub('p1');
    let finish: (value: GitHubPush) => void = () => {};
    send.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const running = push('p1');
    useGitHub.setState({ repository: { ...repository, push: 'manual' } });
    finish(sent);
    await running;
    expect(state().repository?.push).toBe('manual');
  });

  it('forgets a refused permission and says what went wrong', async () => {
    await loadGitHub('p1');
    send.mockRejectedValueOnce(new ApiError(422, 'github_token_invalid'));
    expect(await push('p1')).toBeNull();
    expect(state()).toMatchObject({ state: 'failed', problem: 'tokenExpired', connection: null });
    expect(window.sessionStorage.getItem('ssb.github')).toBeNull();

    connect();
    send.mockRejectedValueOnce(new ApiError(502, 'github_failed'));
    await push('p1');
    expect(state().problem).toBe('pushFailed');
  });
});

describe('pushAfterPublish', () => {
  it('sends unless only the button does, also where the repository was not read yet', async () => {
    get.mockResolvedValueOnce({ ...repository, push: 'publish' });
    await pushAfterPublish('p1');
    expect(send).toHaveBeenCalledOnce();
    get.mockResolvedValueOnce({ ...repository, push: 'manual' });
    await pushAfterPublish('p2');
    get.mockResolvedValueOnce(null);
    await pushAfterPublish('p3');
    expect(send).toHaveBeenCalledOnce();
  });
});

describe('problems', () => {
  it('turns the answers of the API into words', () => {
    expect(problemOf(new ApiError(409, 'github_already_linked'))).toBe('alreadyLinked');
    expect(problemOf(new ApiError(404, 'github_repository_missing'))).toBe('repositoryGone');
    expect(problemOf(new ApiError(400, 'invalid_site'))).toBe('siteInvalid');
    expect(needsPermission('noPermission')).toBe(true);
    expect(needsPermission('network')).toBe(false);
  });
});
