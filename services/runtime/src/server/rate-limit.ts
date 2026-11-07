export interface RateLimiter {
  /** Counts one request for the key; `allowed: false` once the window's limit is used up. */
  hit(key: string): { allowed: boolean; retryAfterSeconds: number };
}

/**
 * A fixed window per key (address + site), kept in memory: enough for one runtime process.
 * Several processes would need a shared counter (PostgreSQL or Redis) behind the same interface.
 */
export function createRateLimiter({
  limit,
  windowMs,
  now = () => Date.now(),
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    hit(key) {
      const time = now();
      let window = windows.get(key);
      if (!window || time - window.start >= windowMs) {
        // Forget finished windows now and then, so the map does not grow forever.
        if (windows.size > 10_000) {
          for (const [k, w] of windows) if (time - w.start >= windowMs) windows.delete(k);
        }
        window = { start: time, count: 0 };
        windows.set(key, window);
      }
      window.count++;
      const retryAfterSeconds = Math.max(1, Math.ceil((window.start + windowMs - time) / 1000));
      return { allowed: window.count <= limit, retryAfterSeconds };
    },
  };
}
