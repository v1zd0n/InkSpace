/**
 * Sends what someone is doing right now (their cursor, the stroke being drawn) at a steady pace
 * instead of on every pointer move: the newest cursor wins, the drawing instructions add up, and
 * nothing is sent while nothing changes. The timers are given, so tests run without waiting.
 */

export interface LiveUpdate<Op, Point> {
  cursor?: Point | null;
  ops?: Op[];
}

export interface Pacer<Op, Point> {
  /** Adds what happened; it goes out with the next beat. */
  push(update: LiveUpdate<Op, Point>): void;
  /** Sends what waits at once (a stroke ended). */
  flush(): void;
  stop(): void;
}

export interface PacerOptions<Op, Point> {
  /** Milliseconds between messages: 66 (15 a second) over a direct connection. */
  interval: number;
  send(update: { cursor: Point | null; ops: Op[] }): void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export function createPacer<Op, Point>({
  interval,
  send,
  setTimer = (run, ms) => setTimeout(run, ms),
  clearTimer = (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
}: PacerOptions<Op, Point>): Pacer<Op, Point> {
  let cursor: Point | null = null;
  let cursorChanged = false;
  let ops: Op[] = [];
  let timer: unknown = null;
  let lastSent = Number.NEGATIVE_INFINITY;

  const flush = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (!cursorChanged && ops.length === 0) return;
    lastSent = Date.now();
    const update = { cursor, ops };
    cursorChanged = false;
    ops = [];
    send(update);
  };

  return {
    push(update) {
      if (update.cursor !== undefined) {
        cursor = update.cursor;
        cursorChanged = true;
      }
      if (update.ops?.length) ops = [...ops, ...update.ops];
      if (timer !== null) return;
      const wait = Math.max(0, interval - (Date.now() - lastSent));
      timer = setTimer(flush, wait);
    },
    flush,
    stop() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      ops = [];
      cursorChanged = false;
    },
  };
}
