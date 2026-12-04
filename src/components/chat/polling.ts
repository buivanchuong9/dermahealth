// Polling that runs only while the page is visible and gives up for good when the
// server says the session may not read. No imports, so it can be tested alone.

export const POLL_MS = 7_000;
/** While signals arrive, polling is only a safety net for a lost one. */
export const LIVE_POLL_MS = 30_000;
const MAX_BACKOFF_MS = 60_000;
/** Retrying cannot fix these: signed out, wrong portal, no access, gone. */
const FATAL_STATUSES = [401, 403, 404];

export interface PollerEnvironment {
  isVisible(): boolean;
  /** Calls `listener` whenever visibility changes; returns the unsubscribe. */
  onVisibilityChange(listener: () => void): () => void;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export interface Poller {
  /** Run now instead of waiting for the next turn. */
  poke(): void;
  stop(): void;
}

export function createPoller(
  tick: () => Promise<void>,
  options: {
    environment: PollerEnvironment;
    /** A function is read before every wait. */
    intervalMs?: number | (() => number);
    onFatal?: (error: unknown) => void;
    onError?: (error: unknown) => void;
  },
): Poller {
  const { environment } = options;
  const interval = () =>
    typeof options.intervalMs === 'function' ? options.intervalMs() : (options.intervalMs ?? POLL_MS);
  let delay = interval();
  let failing = false;
  let timer: unknown;
  let running = false;
  let again = false;
  let stopped = false;

  const cancel = () => {
    if (timer !== undefined) environment.clearTimer(timer);
    timer = undefined;
  };

  const stop = () => {
    stopped = true;
    cancel();
    unsubscribe();
  };

  const run = async () => {
    cancel();
    if (stopped || !environment.isVisible()) return;
    // One request at a time; a poke during a run asks for one more afterwards.
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await tick();
      failing = false;
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status !== undefined && FATAL_STATUSES.includes(status)) {
        stop();
        options.onFatal?.(error);
      } else {
        delay = Math.min((failing ? delay : interval()) * 2, MAX_BACKOFF_MS);
        failing = true;
        options.onError?.(error);
      }
    } finally {
      running = false;
    }
    if (stopped) return;
    if (again) {
      again = false;
      void run();
    } else if (environment.isVisible()) {
      timer = environment.setTimer(() => void run(), failing ? delay : interval());
    }
  };

  const unsubscribe = environment.onVisibilityChange(() => {
    if (environment.isVisible()) void run();
    else cancel();
  });

  void run();
  return { poke: () => void run(), stop };
}
