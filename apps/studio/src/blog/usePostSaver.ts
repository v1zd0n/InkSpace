import { useCallback, useEffect, useRef, useState } from 'react';

import { type Post, PostConflictError, type PostInput, savePost } from '../api/blog';

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'offline' | 'failed' | 'conflict';

/** How long after the last change a post is saved by itself. */
export const autosaveDelay = 1500;

const problems: ReadonlySet<SaveState> = new Set(['offline', 'failed', 'conflict']);

/**
 * What screen readers hear when the save state settles: a problem (a conflict at once), and
 * that saving works again after one – not every "Записано" after each pause. `previous` is the
 * state that settled before (saved or a problem).
 */
export function saveAnnouncement(
  state: SaveState,
  previous: SaveState,
): {
  key: 'blog.save.offline' | 'blog.save.failed' | 'blog.save.conflict' | 'blog.save.recovered';
  politeness: 'polite' | 'assertive';
} | null {
  if (state === previous) return null;
  if (state === 'offline' || state === 'failed' || state === 'conflict') {
    return { key: `blog.save.${state}`, politeness: state === 'conflict' ? 'assertive' : 'polite' };
  }
  if (state === 'saved' && problems.has(previous)) {
    return { key: 'blog.save.recovered', politeness: 'polite' };
  }
  return null;
}

/**
 * Saves a post by itself `autosaveDelay` after the last change, on top of the version it was
 * loaded or last saved at: a newer version elsewhere is a conflict, never overwritten silently,
 * and nothing more is saved until the person chooses (`keepMine`, or loading the other version).
 * `save` saves at once (before publishing, Ctrl+S); a change made while saving is saved right
 * after. Without a connection it waits and saves when the connection is back.
 */
export function usePostSaver(
  projectId: string,
  initial: Post,
  input: () => PostInput,
  onSaved: (post: Post) => void,
) {
  const [state, setState] = useState<SaveState>('saved');
  const version = useRef(initial.version);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  /** Grows with every change; a save covers the changes counted when it started. */
  const changes = useRef(0);
  /** The version saved elsewhere, while a conflict waits for the person's choice. */
  const theirs = useRef<number | null>(null);
  const latestInput = useRef(input);
  const latestSaved = useRef(onSaved);
  useEffect(() => {
    latestInput.current = input;
    latestSaved.current = onSaved;
  });

  const postId = initial.id;

  /** One save of the post as it is now. */
  const attempt = useCallback(async (): Promise<boolean> => {
    if (!navigator.onLine) {
      setState('offline');
      return false;
    }
    setState('saving');
    const covered = changes.current;
    try {
      const saved = await savePost(projectId, postId, latestInput.current(), version.current);
      version.current = saved.version;
      latestSaved.current(saved);
      setState(changes.current === covered ? 'saved' : 'unsaved');
      return true;
    } catch (error) {
      if (error instanceof PostConflictError) {
        theirs.current = error.currentVersion;
        setState('conflict');
      } else {
        setState(navigator.onLine ? 'failed' : 'offline');
      }
      return false;
    }
  }, [projectId, postId]);

  const save = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (running.current) {
      // Saving already: once more right after, with what changed meanwhile.
      again.current = true;
      return running.current;
    }
    const run = (async () => {
      let ok: boolean;
      do {
        again.current = false;
        ok = await attempt();
      } while (ok && again.current);
      running.current = null;
      return ok;
    })();
    running.current = run;
    return run;
  }, [attempt]);

  /** Something changed: saved by itself after a pause (not while a conflict waits). */
  const changed = useCallback(() => {
    changes.current += 1;
    if (theirs.current !== null) return;
    setState('unsaved');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), autosaveDelay);
  }, [save]);

  /** After a conflict: this version is saved on top of the one saved elsewhere. */
  const keepMine = useCallback(() => {
    if (theirs.current !== null) version.current = theirs.current;
    theirs.current = null;
    return save();
  }, [save]);

  /** A version saved by another call (publish, unpublish) is the new base. */
  const based = useCallback((post: Post) => {
    version.current = post.version;
  }, []);

  useEffect(() => {
    if (state !== 'offline') return;
    const online = () => void save();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [state, save]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { state, changed, save, keepMine, based };
}
