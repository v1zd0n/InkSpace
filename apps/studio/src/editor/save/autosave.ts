import type { Operation, SiteOperation } from '@ssb/schema';
import { create } from 'zustand';

import { saveOperations, saveSiteOperations, VersionConflictError } from '../../api/pages';
import { useEditorStore } from '../editorStore';
import { createOfflineQueue, type OfflineQueue } from './offlineQueue';

/**
 * saved: the server has everything. unsaved: changes wait for the pause before saving.
 * saving: a request is on its way. offline: no connection; changes are kept on this computer.
 * conflict: the page changed elsewhere. error: the server refused or failed; retried later.
 */
export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'offline' | 'conflict' | 'error';

export const useSaveStatus = create<{ status: SaveStatus }>()(() => ({ status: 'saved' }));

export interface AutosaveOptions {
  /** Pause after the last change before saving (ms). */
  readonly delay?: number;
  /** Wait before trying again after a failed save (ms). */
  readonly retryDelay?: number;
  readonly save?: typeof saveOperations;
  readonly saveSite?: typeof saveSiteOperations;
  readonly queue?: OfflineQueue;
  readonly isOnline?: () => boolean;
}

export interface Autosaver {
  /** Saves after every change (after a pause) until stop(). */
  start(): void;
  stop(): void;
  /** Saves what is unsaved now, without waiting for the pause. */
  flush(): Promise<void>;
  /**
   * Re-applies changes of a page (and of the site) that were kept on this computer but never
   * saved: the tab was closed or the connection lost. Returns how many operations came back.
   */
  restore(projectId: string, pageId: string): Promise<number>;
}

type State = ReturnType<typeof useEditorStore.getState>;

/** What is saved: the open page's operations, or the site's (design tokens). */
interface Channel {
  /** Key of the changes: the page id, or "site". */
  key(state: State): string | null;
  pending(state: State): readonly (Operation | SiteOperation)[];
  version(state: State): number;
  send(projectId: string, key: string, version: number, ops: unknown[]): Promise<number>;
  markSaved(count: number, version: number): void;
  restore(ops: readonly (Operation | SiteOperation)[]): void;
}

/** Key of the site's changes in the offline queue; no page id starts with "~". */
export const siteQueueKey = '~site';

type Outcome = 'idle' | 'saved' | 'left' | 'offline' | 'conflict' | 'error';

/**
 * Saves the editor's changes: 2 seconds after the last change, one batch at a time, with the
 * version the batch was made on (the server answers 409 when the page or the site changed
 * elsewhere). Page and site operations are saved separately, each to its own endpoint.
 * Unsaved operations are mirrored to IndexedDB at once, so nothing is lost when the tab closes
 * or the connection drops; they are sent when the connection is back.
 */
export function createAutosaver({
  delay = 2000,
  retryDelay = 10_000,
  save = saveOperations,
  saveSite = saveSiteOperations,
  queue = createOfflineQueue(),
  isOnline = () => navigator.onLine,
}: AutosaveOptions = {}): Autosaver {
  const store = useEditorStore;
  const setStatus = (status: SaveStatus) => useSaveStatus.setState({ status });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> = Promise.resolve();
  let mirroring: Promise<void> = Promise.resolve();
  let stopListening: (() => void) | null = null;

  const channels: readonly Channel[] = [
    {
      key: (state) => state.page?.id ?? null,
      pending: (state) => state.pending,
      version: (state) => state.pageVersion,
      send: (projectId, pageId, version, ops) =>
        save(projectId, pageId, version, ops as Operation[]),
      markSaved: (count, version) => store.getState().markSaved(count, version),
      restore: (ops) => store.getState().restorePending(ops as Operation[]),
    },
    {
      key: (state) => (state.site ? siteQueueKey : null),
      pending: (state) => state.sitePending,
      version: (state) => state.siteVersion,
      send: (projectId, _key, version, ops) => saveSite(projectId, version, ops as SiteOperation[]),
      markSaved: (count, version) => store.getState().markSiteSaved(count, version),
      restore: (ops) => store.getState().restoreSitePending(ops as SiteOperation[]),
    },
  ];

  const unsaved = (state: State) => channels.some((channel) => channel.pending(state).length);

  /** Writes the unsaved operations of each channel to IndexedDB, in order. */
  const keep = () => {
    const state = store.getState();
    const { projectId } = state;
    if (!projectId) return mirroring;
    for (const channel of channels) {
      const key = channel.key(state);
      if (!key) continue;
      const operations = [...channel.pending(state)];
      const baseVersion = channel.version(state);
      mirroring = mirroring.then(() =>
        operations.length
          ? queue.write(projectId, key, { baseVersion, operations })
          : queue.clear(projectId, key),
      );
    }
    return mirroring;
  };

  const later = (wait: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), wait);
  };

  const attemptChannel = async (channel: Channel): Promise<Outcome> => {
    const state = store.getState();
    const { projectId } = state;
    const key = channel.key(state);
    const operations = [...channel.pending(state)];
    if (!projectId || !key || operations.length === 0) return 'idle';
    if (!isOnline()) {
      await keep();
      return 'offline';
    }
    setStatus('saving');
    try {
      const version = await channel.send(projectId, key, channel.version(state), operations);
      const now = store.getState();
      // Another page or project may have been opened meanwhile; its changes are not these.
      if (now.projectId === projectId && channel.key(now) === key) {
        channel.markSaved(operations.length, version);
      }
      await keep();
      return channel.pending(store.getState()).length ? 'left' : 'saved';
    } catch (error) {
      await keep();
      if (error instanceof VersionConflictError) return 'conflict';
      return !isOnline() || error instanceof TypeError ? 'offline' : 'error';
    }
  };

  const attempt = async () => {
    clearTimeout(timer);
    const outcomes: Outcome[] = [];
    for (const channel of channels) outcomes.push(await attemptChannel(channel));
    for (const problem of ['conflict', 'offline', 'error'] as const) {
      if (!outcomes.includes(problem)) continue;
      setStatus(problem);
      if (problem !== 'conflict') later(retryDelay);
      return;
    }
    if (outcomes.includes('left')) {
      setStatus('unsaved');
      later(delay);
    } else if (outcomes.includes('saved') || useSaveStatus.getState().status !== 'conflict') {
      setStatus('saved');
    }
  };

  /** One save at a time: a flush during a save runs after it, with what came in meanwhile. */
  const flush = () => {
    saving = saving.then(attempt, attempt);
    return saving;
  };

  const onChange = () => {
    setStatus('unsaved');
    void keep();
    later(delay);
  };

  const restoreChannel = async (channel: Channel, projectId: string, key: string) => {
    const state = store.getState();
    // Changes still in memory (e.g. site changes while another page opens) are not kept twice.
    if (channel.pending(state).length) return 0;
    const kept = await queue.read(projectId, key);
    if (!kept?.operations.length) return 0;
    const version = channel.version(store.getState());
    if (kept.baseVersion !== version) {
      // One version further: the batch reached the server just before the tab closed.
      if (kept.baseVersion + 1 === version) {
        await queue.clear(projectId, key);
        return 0;
      }
      // Changed elsewhere since: the kept changes stay kept, and the editor says so.
      setStatus('conflict');
      return 0;
    }
    try {
      // Operations name blocks by id, so they still fit the page they were made on.
      channel.restore(kept.operations);
    } catch {
      setStatus('conflict');
      return 0;
    }
    return kept.operations.length;
  };

  return {
    start() {
      if (stopListening) return;
      const unsubscribe = store.subscribe((state, previous) => {
        if (state.page?.id !== previous.page?.id && !unsaved(state)) setStatus('saved');
        if (
          state.pending.length > previous.pending.length ||
          state.sitePending.length > previous.sitePending.length
        ) {
          onChange();
        }
      });
      const online = () => void flush();
      const hidden = () => {
        if (document.visibilityState === 'hidden') void flush();
      };
      // Leaving with unsaved changes: they are kept in IndexedDB, and the browser asks first.
      const leaving = (event: BeforeUnloadEvent) => {
        if (!unsaved(store.getState())) return;
        void keep();
        event.preventDefault();
      };
      window.addEventListener('online', online);
      document.addEventListener('visibilitychange', hidden);
      window.addEventListener('beforeunload', leaving);
      stopListening = () => {
        unsubscribe();
        window.removeEventListener('online', online);
        document.removeEventListener('visibilitychange', hidden);
        window.removeEventListener('beforeunload', leaving);
      };
    },
    stop() {
      clearTimeout(timer);
      stopListening?.();
      stopListening = null;
    },
    flush,
    async restore(projectId, pageId) {
      const state = store.getState();
      if (state.projectId !== projectId || state.page?.id !== pageId) return 0;
      const [page, site] = channels;
      return (
        (page ? await restoreChannel(page, projectId, pageId) : 0) +
        (site ? await restoreChannel(site, projectId, siteQueueKey) : 0)
      );
    },
  };
}

/** The autosaver of the editor; EditorPage starts it, the editor loader flushes and restores. */
export const autosaver = createAutosaver();
