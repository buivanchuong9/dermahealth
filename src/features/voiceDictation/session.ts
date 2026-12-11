// The life of one voice recording, without any browser API so node --test can run it.
// Every start, retry and cancel begins a new "run"; an answer that belongs to an older
// run is dropped, so nothing late can reach the draft.

export const MAX_RECORDING_MS = 60_000;
export const MIN_RECORDING_MS = 500;
export const REQUEST_TIMEOUT_MS = 55_000;
/** Peak amplitude below this is a muted or dead microphone, not speech. */
export const SILENCE_PEAK = 0.01;

export type Phase =
  | 'idle'
  | 'requesting'
  | 'recording'
  | 'paused'
  | 'finalizing'
  | 'processing'
  | 'recognizing'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface Failure {
  message: string;
  /** The recording is still in memory and can be sent again. */
  retryable: boolean;
}

export interface State {
  phase: Phase;
  failure?: Failure;
  /** Something worth saying that did not stop the work. */
  notice?: string;
}

export interface Recorder {
  /** Whatever the level meter listens to. */
  source?: unknown;
  pause(): void;
  resume(): void;
  /** Stops and returns everything recorded. */
  finish(): Promise<Blob>;
  /** Frees the microphone. Safe to call twice. */
  release(): void;
}

export interface Prepared {
  wav: Blob;
  durationMs: number;
  peak: number;
}

export interface Deps<Result> {
  /** Asks for the microphone and starts recording. */
  open(onInterrupted: () => void): Promise<Recorder>;
  prepare(recording: Blob): Promise<Prepared>;
  transcribe(wav: Blob, signal: AbortSignal): Promise<Result>;
  deliver(result: Result): void;
  now(): number;
  later(work: () => void, ms: number): () => void;
}

const ACTIVE: readonly Phase[] = ['requesting', 'recording', 'paused', 'finalizing', 'processing', 'recognizing'];
export const isActive = (phase: Phase) => ACTIVE.includes(phase);

export function describeError(stage: 'open' | 'prepare' | 'send', error: unknown): Failure {
  const { name = '', message = '', status } = (error ?? {}) as { name?: string; message?: string; status?: number };
  const fail = (text: string, retryable = false) => ({ message: text, retryable });
  if (stage === 'open') {
    if (name === 'NotAllowedError' || name === 'SecurityError')
      return fail('Bạn chưa cho phép dùng micrô. Hãy bật quyền micrô cho trang này trong trình duyệt.');
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return fail('Không tìm thấy micrô trên thiết bị.');
    if (name === 'NotReadableError') return fail('Micrô đang được ứng dụng khác sử dụng.');
    if (name === 'NotSupportedError') return fail('Trình duyệt này không hỗ trợ ghi âm (cần kết nối HTTPS).');
    return fail('Không mở được micrô.');
  }
  if (stage === 'prepare') return fail('Không đọc được bản ghi. Hãy thử ghi lại.');
  if (status === 404 || status === 403) return fail('Bạn không còn quyền dùng cuộc trò chuyện này.');
  if (status === 400 || status === 413 || status === 415) return fail(message);
  if (status !== undefined) return fail(message || 'Không nhận dạng được. Vui lòng thử lại.', true);
  return fail('Mất kết nối mạng. Bản ghi vẫn còn, bạn có thể thử lại.', true);
}

export class DictationSession<Result> {
  private deps!: Deps<Result>;
  private state: State = { phase: 'idle' };
  private listeners = new Set<() => void>();
  private run = 0;
  private recorder: Recorder | null = null;
  private wav: Blob | null = null;
  private request: AbortController | null = null;
  private cancelLimit: (() => void) | null = null;
  private recordedMs = 0;
  private resumedAt = 0;

  constructor(deps?: Deps<Result>) {
    if (deps) this.deps = deps;
  }

  /** The screen hands over fresh callbacks after each render; the recording carries on. */
  use(deps: Deps<Result>) {
    this.deps = deps;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  get source() {
    return this.recorder?.source;
  }
  /** Recorded time, pauses excluded. */
  elapsedMs() {
    return this.recordedMs + (this.state.phase === 'recording' ? this.deps.now() - this.resumedAt : 0);
  }

  private set(state: State) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  async start() {
    if (isActive(this.state.phase)) return;
    const run = ++this.run;
    this.wav = null;
    this.recordedMs = 0;
    this.set({ phase: 'requesting' });
    let recorder: Recorder;
    try {
      recorder = await this.deps.open(() => this.interrupted(run));
    } catch (error) {
      if (run === this.run) this.set({ phase: 'error', failure: describeError('open', error) });
      return;
    }
    // Cancelled or left while the browser was still asking.
    if (run !== this.run) return recorder.release();
    this.recorder = recorder;
    this.record();
  }

  private record() {
    this.resumedAt = this.deps.now();
    this.cancelLimit = this.deps.later(
      () => void this.stop('Đã đạt giới hạn 60 giây.'),
      MAX_RECORDING_MS - this.recordedMs,
    );
    this.set({ phase: 'recording' });
  }

  pause() {
    if (this.state.phase !== 'recording') return;
    this.recordedMs = this.elapsedMs();
    this.cancelLimit?.();
    this.recorder?.pause();
    this.set({ phase: 'paused' });
  }

  resume() {
    if (this.state.phase !== 'paused') return;
    this.recorder?.resume();
    this.record();
  }

  private interrupted(run: number) {
    if (run === this.run) void this.stop('Micrô bị ngắt; đang nhận dạng phần đã ghi.');
  }

  async stop(notice?: string) {
    const recorder = this.recorder;
    if (!recorder || (this.state.phase !== 'recording' && this.state.phase !== 'paused')) return;
    const run = this.run;
    this.recordedMs = this.elapsedMs();
    this.cancelLimit?.();
    this.set({ phase: 'finalizing', notice });
    let prepared: Prepared;
    try {
      const recording = await recorder.finish();
      this.release();
      if (run !== this.run) return;
      this.set({ phase: 'processing', notice });
      prepared = await this.deps.prepare(recording);
    } catch (error) {
      this.release();
      if (run === this.run) this.set({ phase: 'error', failure: describeError('prepare', error) });
      return;
    }
    if (run !== this.run) return;
    // Checked here so that nothing useless takes a turn on the speech server.
    const problem =
      prepared.durationMs < MIN_RECORDING_MS
        ? 'Bản ghi quá ngắn.'
        : prepared.peak < SILENCE_PEAK
          ? 'Không nghe thấy tiếng. Hãy kiểm tra micrô.'
          : null;
    if (problem) return this.set({ phase: 'error', failure: { message: problem, retryable: false } });
    this.wav = prepared.wav;
    await this.send(run, notice);
  }

  /** Sends the same recording again after a failure that may pass. */
  async retry() {
    if (this.state.phase !== 'error' || !this.wav) return;
    await this.send(++this.run);
  }

  private async send(run: number, notice?: string) {
    const request = new AbortController();
    this.request = request;
    let timedOut = false;
    const cancelTimeout = this.deps.later(() => {
      timedOut = true;
      request.abort();
    }, REQUEST_TIMEOUT_MS);
    this.set({ phase: 'recognizing', notice });
    try {
      const result = await this.deps.transcribe(this.wav!, request.signal);
      if (run !== this.run) return;
      this.wav = null;
      this.deps.deliver(result);
      this.set({ phase: 'completed', notice });
    } catch (error) {
      if (run !== this.run) return;
      const failure = timedOut
        ? { message: 'Nhận dạng quá lâu. Bạn có thể thử lại.', retryable: true }
        : describeError('send', error);
      if (!failure.retryable) this.wav = null;
      this.set({ phase: 'error', failure });
    } finally {
      cancelTimeout();
    }
  }

  private release() {
    this.recorder?.release();
    this.recorder = null;
  }

  private drop() {
    this.run += 1;
    this.cancelLimit?.();
    this.request?.abort();
    this.release();
    this.wav = null;
  }

  cancel() {
    if (!isActive(this.state.phase)) return;
    this.drop();
    this.set({ phase: 'cancelled' });
  }

  /** Closes a finished or failed result and forgets the recording. */
  dismiss() {
    if (isActive(this.state.phase)) return;
    this.wav = null;
    this.set({ phase: 'idle' });
  }

  /** Leaving the conversation: stop everything, keep nothing. */
  dispose() {
    this.drop();
    this.set({ phase: 'idle' });
  }
}
