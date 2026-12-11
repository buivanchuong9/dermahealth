// Decides whether the microphone is filtered. Free of the media SDK and of Web Audio so
// node --test can run it.
//
// The rule everything here serves: the filter may fail, the voice may not. Whatever goes
// wrong, the person is still heard through the browser's own processing.

/** "idle": the filter is wanted, but there is no microphone to put it on yet. */
export type NoiseFilterStatus = "idle" | "off" | "starting" | "on" | "unavailable";

export interface Filterable<P> {
  setProcessor(processor: P): Promise<unknown>;
  stopProcessor(): Promise<unknown>;
}

export interface NoiseFilterOptions<P> {
  /** False where the browser cannot run the filter at all. */
  supported: boolean;
  /** `onFailure` reports a filter that breaks while it is running. */
  createProcessor(onFailure: (error: unknown) => void): Promise<P>;
  /** Frees a processor the track never took. */
  discard(processor: P): void;
  preference: { read(): boolean; write(enabled: boolean): void };
}

export function createNoiseFilter<P>(options: NoiseFilterOptions<P>) {
  const { supported, preference } = options;
  let enabled = preference.read();
  let track: Filterable<P> | null = null;
  let filtered: Filterable<P> | null = null;
  const resting = (): NoiseFilterStatus => (!enabled ? "off" : supported ? "idle" : "unavailable");
  let status = resting();
  const listeners = new Set<() => void>();

  const publish = (next: NoiseFilterStatus) => {
    if (next === status) return;
    status = next;
    for (const listener of listeners) listener();
  };

  // One change at a time: a second tap must not build a second audio graph.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (step: () => Promise<void>) => (queue = queue.then(step));

  const remove = async () => {
    const target = filtered;
    filtered = null;
    // A track that has already been stopped has dropped its processor itself.
    await target?.stopProcessor().catch(() => undefined);
  };

  const fail = (broken: Filterable<P>) =>
    enqueue(async () => {
      if (filtered !== broken) return;
      await remove();
      publish("unavailable");
    });

  const apply = async () => {
    const target = track;
    if (!enabled || !supported || !target) {
      await remove();
      return publish(resting());
    }
    if (filtered === target) return publish("on");
    await remove();
    publish("starting");
    let processor: P | null = null;
    try {
      processor = await options.createProcessor(() => void fail(target));
      // Left, switched off or switched microphone while the model was loading.
      if (!enabled || track !== target) return options.discard(processor);
      await target.setProcessor(processor);
      filtered = target;
      publish("on");
    } catch {
      if (processor) options.discard(processor);
      publish("unavailable");
    }
  };

  return {
    status: () => status,
    enabled: () => enabled,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** A new microphone track. Resolves once it is filtered, or known not to be. Never throws. */
    attach(next: Filterable<P>): Promise<void> {
      track = next;
      return enqueue(apply);
    },
    /** The call is over; the stopped track has already destroyed its processor. */
    detach(): void {
      track = filtered = null;
      publish(resting());
    },
    setEnabled(next: boolean): Promise<void> {
      enabled = next;
      preference.write(next);
      return enqueue(apply);
    },
  };
}
