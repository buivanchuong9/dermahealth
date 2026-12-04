// Keeps fast typing from turning into errors. No imports, so it can be tested alone.

const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Sends one at a time, in the order typed. A "too many requests" answer is waited
 * out and tried again, so callers only see it if it lasts about a minute. Safe
 * because every message keeps its client id, which the server stores once.
 */
export function createSendQueue(wait: (ms: number) => Promise<void> = sleep) {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(send: () => Promise<T>): Promise<T> {
    const result = tail.then(async () => {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await send();
        } catch (error) {
          if ((error as { status?: number })?.status !== 429 || attempt >= RETRY_MS.length) throw error;
          await wait(RETRY_MS[attempt]);
        }
      }
    });
    // One failure must not stop the messages behind it.
    tail = result.catch(() => undefined);
    return result;
  };
}

/** Runs at once, then at most once per gap; calls in between collapse into one at the end. */
export function throttle(run: () => void, gapMs: number): () => void {
  let last = 0;
  let waiting = false;
  return () => {
    if (waiting) return;
    const left = last + gapMs - Date.now();
    if (left <= 0) {
      last = Date.now();
      run();
      return;
    }
    waiting = true;
    setTimeout(() => {
      waiting = false;
      last = Date.now();
      run();
    }, left);
  };
}
