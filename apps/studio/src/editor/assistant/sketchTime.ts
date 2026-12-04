import { create } from 'zustand';

/**
 * The time of the sketch: the words of a site often come in a few seconds, sooner than its plan
 * is drawn. A site built at once waits for the pencil to stop, or for people to skip the sketch.
 */
interface SketchTime {
  /** When the pencil stops (as `performance.now()` counts), or null when nothing is sketched. */
  until: number | null;
  begin(ms: number): void;
  skip(): void;
}

export const useSketchTime = create<SketchTime>()((set) => ({
  until: null,
  begin: (ms) => set({ until: performance.now() + ms }),
  skip: () => set({ until: null }),
}));

/** Comes when the pencil has stopped (at once when nothing is sketched). */
export async function sketchDone(): Promise<void> {
  for (;;) {
    const { until } = useSketchTime.getState();
    const left = until === null ? 0 : until - performance.now();
    if (left <= 0) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, left);
      const stop = useSketchTime.subscribe(done);
      function done() {
        clearTimeout(timer);
        stop();
        resolve();
      }
    });
  }
}
