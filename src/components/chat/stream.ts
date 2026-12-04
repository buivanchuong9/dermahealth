// Reads the server's signal stream. fetch, not EventSource, so the token stays in a
// header. No imports, so it can be tested alone.

export interface ChatSignal {
  type: 'changed' | 'typing';
  side?: 'patient' | 'staff';
  /** Only new messages: reactions, pins and read state are as they were. */
  only?: 'messages';
}

/** Splits received text into complete signals and the unfinished remainder. */
export function parseSignals(buffer: string): { signals: ChatSignal[]; rest: string } {
  const blocks = buffer.split('\n\n');
  const rest = blocks.pop() ?? '';
  const signals: ChatSignal[] = [];
  for (const block of blocks) {
    if (!block.startsWith('data: ')) continue; // comments and keep-alives
    try {
      signals.push(JSON.parse(block.slice(6)) as ChatSignal);
    } catch {
      // A broken event is dropped; polling still brings the data.
    }
  }
  return { signals, rest };
}

const RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

/** Keeps a stream open until stopped. Gives up when the server refuses: polling remains. */
export function followSignals(
  connect: (signal: AbortSignal) => Promise<Response>,
  onSignal: (signal: ChatSignal) => void,
  /** Whether signals are arriving now, so polling can slow down. */
  onConnected?: (connected: boolean) => void,
): () => void {
  const abort = new AbortController();
  void (async () => {
    let delay = RETRY_MS;
    while (!abort.signal.aborted) {
      try {
        const res = await connect(abort.signal);
        if ([204, 401, 403, 404].includes(res.status)) return;
        if (res.ok && res.body) {
          delay = RETRY_MS;
          onConnected?.(true);
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            const parsed = parseSignals(buffer + decoder.decode(value, { stream: true }));
            buffer = parsed.rest;
            parsed.signals.forEach(onSignal);
          }
        } else delay = Math.min(delay * 2, MAX_RETRY_MS);
      } catch {
        delay = Math.min(delay * 2, MAX_RETRY_MS);
      }
      onConnected?.(false);
      if (!abort.signal.aborted) await new Promise((resolve) => setTimeout(resolve, delay));
    }
  })();
  return () => abort.abort();
}
