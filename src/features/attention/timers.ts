// Timers that keep their pace in a tab nobody is looking at. A browser slows the timers of a
// background page to one a second and, after a few minutes, to one a minute, which would
// make a ringing call or a new message arrive late. A worker's timers are not slowed.

type Handle = number;

let worker: Worker | undefined;
let failed = false;
let nextId = 1;
const callbacks = new Map<Handle, () => void>();

function ensureWorker(): Worker | undefined {
  if (worker || failed || typeof Worker === "undefined" || typeof Blob === "undefined") return worker;
  try {
    const code = `
      const timers = new Map();
      onmessage = (event) => {
        const { op, id, ms } = event.data;
        if (op === "set") timers.set(id, setTimeout(() => { timers.delete(id); postMessage(id); }, ms));
        else if (op === "clear") { clearTimeout(timers.get(id)); timers.delete(id); }
      };`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event: MessageEvent<number>) => {
      const run = callbacks.get(event.data);
      callbacks.delete(event.data);
      run?.();
    };
    worker.onerror = () => {
      // The page's policy may refuse workers; fall back to ordinary timers for good.
      failed = true;
      worker = undefined;
    };
  } catch {
    failed = true;
  }
  return worker;
}

export function setSteadyTimeout(callback: () => void, ms: number): Handle {
  const w = ensureWorker();
  if (!w) return -window.setTimeout(callback, ms) as Handle;
  const id = nextId++;
  callbacks.set(id, callback);
  w.postMessage({ op: "set", id, ms });
  return id;
}

export function clearSteadyTimeout(handle: Handle): void {
  if (handle < 0) return window.clearTimeout(-handle);
  callbacks.delete(handle);
  worker?.postMessage({ op: "clear", id: handle });
}

/** Repeats until the returned function is called. */
export function setSteadyInterval(callback: () => void, ms: number): () => void {
  let handle: Handle;
  let stopped = false;
  const turn = () => {
    if (stopped) return;
    callback();
    handle = setSteadyTimeout(turn, ms);
  };
  handle = setSteadyTimeout(turn, ms);
  return () => {
    stopped = true;
    clearSteadyTimeout(handle);
  };
}
