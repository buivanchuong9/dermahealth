/**
 * The refresh cookie works once: the server treats a second use as theft and ends the
 * whole session. So only one renewal may be in the air, in this tab (callers share it)
 * and across tabs (a browser lock, after which the next tab sends the new cookie).
 * Imports nothing, so it can be tested on its own.
 */
export interface Locks {
  request<T>(name: string, run: () => Promise<T>): Promise<T>;
}

const LOCK = "dh-session-renewal";

export function singleRenewal<T>(
  run: () => Promise<T>,
  // Missing on insecure origins and old browsers; then only this tab is serialised.
  locks: Locks | undefined = (globalThis.navigator as { locks?: Locks } | undefined)?.locks,
): () => Promise<T> {
  let current: Promise<T> | null = null;
  return () => {
    current ??= (locks ? locks.request(LOCK, run) : run()).finally(() => {
      current = null;
    });
    return current;
  };
}

/** Only these mean the session is over; 429, 5xx and a lost network are worth another try. */
export const endsSession = (status: number) => status === 401 || status === 403;
