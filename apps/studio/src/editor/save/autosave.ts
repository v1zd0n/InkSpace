import { create } from 'zustand';

import { saveOperations, VersionConflictError } from '../../api/pages';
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
   * Re-applies changes of a page that were kept on this computer but never saved (the tab was
   * closed or the connection lost). Returns how many operations came back.
   */
  restore(projectId: string, pageId: string): Promise<number>;
}

/**
 * Saves the editor's page: 2 seconds after the last change, one batch at a time, with the
 * version the batch was made on (the server answers 409 when the page changed elsewhere).
 * Unsaved operations are mirrored to IndexedDB at once, so nothing is lost when the tab closes
 * or the connection drops; they are sent when the connection is back.
 */
export function createAutosaver({
  delay = 2000,
  retryDelay = 10_000,
  save = saveOperations,
  queue = createOfflineQueue(),
  isOnline = () => navigator.onLine,
}: AutosaveOptions = {}): Autosaver {
  const store = useEditorStore;
  const setStatus = (status: SaveStatus) => useSaveStatus.setState({ status });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> = Promise.resolve();
  let mirroring: Promise<void> = Promise.resolve();
  let stopListening: (() => void) | null = null;

  /** Writes the unsaved operations to IndexedDB, in order. */
  const keep = () => {
    const { projectId, page, pageVersion, pending } = store.getState();
    if (!projectId || !page) return mirroring;
    const operations = [...pending];
    mirroring = mirroring.then(() =>
      operations.length
        ? queue.write(projectId, page.id, { baseVersion: pageVersion, operations })
        : queue.clear(projectId, page.id),
    );
    return mirroring;
  };

  const later = (wait: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), wait);
  };

  const attempt = async () => {
    clearTimeout(timer);
    const { projectId, page, pageVersion, pending } = store.getState();
    if (!projectId || !page || pending.length === 0) {
      if (useSaveStatus.getState().status !== 'conflict') setStatus('saved');
      return;
    }
    if (!isOnline()) {
      setStatus('offline');
      await keep();
      return;
    }
    const operations = [...pending];
    setStatus('saving');
    try {
      const version = await save(projectId, page.id, pageVersion, operations);
      const now = store.getState();
      // Another page may have been opened meanwhile; its changes are not these.
      if (now.projectId === projectId && now.page?.id === page.id) {
        now.markSaved(operations.length, version);
      }
      await keep();
      const left = store.getState().pending.length;
      setStatus(left ? 'unsaved' : 'saved');
      if (left) later(delay);
    } catch (error) {
      await keep();
      if (error instanceof VersionConflictError) {
        setStatus('conflict');
        return;
      }
      setStatus(!isOnline() || error instanceof TypeError ? 'offline' : 'error');
      later(retryDelay);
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

  return {
    start() {
      if (stopListening) return;
      const unsubscribe = store.subscribe((state, previous) => {
        if (state.page?.id !== previous.page?.id && state.pending.length === 0) {
          setStatus('saved');
        }
        if (state.pending.length > previous.pending.length) onChange();
      });
      const online = () => void flush();
      const hidden = () => {
        if (document.visibilityState === 'hidden') void flush();
      };
      // Leaving with unsaved changes: they are kept in IndexedDB, and the browser asks first.
      const leaving = (event: BeforeUnloadEvent) => {
        if (store.getState().pending.length === 0) return;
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
      const kept = await queue.read(projectId, pageId);
      const state = store.getState();
      if (!kept?.operations.length || state.projectId !== projectId || state.page?.id !== pageId) {
        return 0;
      }
      if (kept.baseVersion !== state.pageVersion) {
        // One version further: the batch reached the server just before the tab closed.
        if (kept.baseVersion + 1 === state.pageVersion) {
          await queue.clear(projectId, pageId);
          return 0;
        }
        // Changed elsewhere since: the kept changes stay kept, and the editor says so.
        setStatus('conflict');
        return 0;
      }
      try {
        // Operations name blocks by id, so they usually still fit a page that changed since.
        state.restorePending(kept.operations);
      } catch {
        setStatus('conflict');
        return 0;
      }
      return kept.operations.length;
    },
  };
}

/** The autosaver of the editor; EditorPage starts it, the editor loader flushes and restores. */
export const autosaver = createAutosaver();
