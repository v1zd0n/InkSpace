import type { Database } from '../db/client.js';
import { publishDuePosts } from './posts.js';

export interface PostSchedulerOptions {
  db: Database;
  /** Builds a project's online site again with its current posts (publishing's `refreshSite`). */
  refreshSite: (projectId: string) => Promise<void>;
  /** How often to look for posts whose time has come; a minute by default. */
  intervalMs?: number;
  onError?: (error: unknown, projectId: string | null) => void;
  now?: () => Date;
}

export interface PostScheduler {
  /** Publishes the posts whose time has come and builds their sites again; one run at a time. */
  runOnce(): Promise<void>;
  stop(): void;
}

/** Puts scheduled posts online when their time comes, by itself (B19). */
export function startPostScheduler({
  db,
  refreshSite,
  intervalMs = 60_000,
  onError = () => {},
  now = () => new Date(),
}: PostSchedulerOptions): PostScheduler {
  let running: Promise<void> | null = null;

  const run = async () => {
    let projectIds: string[];
    try {
      projectIds = await publishDuePosts(db, now());
    } catch (error) {
      onError(error, null);
      return;
    }
    for (const projectId of projectIds) {
      try {
        await refreshSite(projectId);
      } catch (error) {
        onError(error, projectId);
      }
    }
  };

  const runOnce = () => {
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  };

  const timer = setInterval(() => void runOnce(), intervalMs);
  // The scheduler alone never keeps the process running.
  timer.unref();
  return { runOnce, stop: () => clearInterval(timer) };
}
