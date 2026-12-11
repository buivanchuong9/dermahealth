import assert from "node:assert/strict";
import { test } from "node:test";
import { describeError, DictationSession, MAX_RECORDING_MS, REQUEST_TIMEOUT_MS, type Deps, type Prepared, type Recorder } from "./session.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(prepared: Partial<Prepared> = {}) {
  const log = { opened: 0, released: 0, sent: 0, delivered: [] as string[], signals: [] as AbortSignal[] };
  const timers = new Map<number, { at: number; work: () => void }>();
  let clock = 0;
  let id = 0;
  let interrupt = () => {};
  const answers: ReturnType<typeof deferred<string>>[] = [];
  let open: Promise<Recorder> | null = null;
  const recorder = (): Recorder => {
    let released = false;
    return {
      pause() {},
      resume() {},
      finish: async () => new Blob(["x"]),
      release: () => {
        if (!released) log.released++;
        released = true;
      },
    };
  };
  const deps: Deps<string> = {
    open: (onInterrupted) => {
      log.opened++;
      interrupt = onInterrupted;
      return open ?? Promise.resolve(recorder());
    },
    prepare: async () => ({ wav: new Blob(["wav"]), durationMs: 2_000, peak: 0.5, ...prepared }),
    transcribe: (_wav, signal) => {
      log.sent++;
      log.signals.push(signal);
      const answer = deferred<string>();
      answers.push(answer);
      signal.addEventListener("abort", () => answer.reject(new DOMException("aborted", "AbortError")));
      return answer.promise;
    },
    deliver: (text) => log.delivered.push(text),
    now: () => clock,
    later: (work, ms) => {
      const key = ++id;
      timers.set(key, { at: clock + ms, work });
      return () => timers.delete(key);
    },
  };
  const session = new DictationSession(deps);
  const advance = async (ms: number) => {
    clock += ms;
    for (const [key, timer] of timers) {
      if (timer.at <= clock) {
        timers.delete(key);
        timer.work();
      }
    }
    await settle();
  };
  return {
    session, log, answers, advance, recorder,
    interrupt: () => interrupt(),
    openLater: () => {
      const pending = deferred<Recorder>();
      open = pending.promise;
      return pending;
    },
    phase: () => session.getState().phase,
  };
}

test("records, pauses, resumes and delivers one transcript from one upload", async () => {
  const t = setup();
  await t.session.start();
  await t.advance(3_000);
  t.session.pause();
  await t.advance(10_000);
  assert.equal(t.session.elapsedMs(), 3_000);
  t.session.resume();
  await t.advance(2_000);
  assert.equal(t.session.elapsedMs(), 5_000);
  const stopped = t.session.stop();
  void t.session.stop();
  await settle();
  assert.equal(t.phase(), "recognizing");
  t.answers[0].resolve("xin chào");
  await stopped;
  assert.deepEqual([t.phase(), t.log.sent, t.log.released, t.log.delivered], ["completed", 1, 1, ["xin chào"]]);
});

test("a double click opens one microphone", async () => {
  const t = setup();
  void t.session.start();
  await t.session.start();
  await t.session.start();
  assert.equal(t.log.opened, 1);
});

test("cancelling while the permission prompt is open still frees the microphone", async () => {
  const t = setup();
  const pending = t.openLater();
  const started = t.session.start();
  t.session.cancel();
  pending.resolve(t.recorder());
  await started;
  assert.deepEqual([t.phase(), t.log.released], ["cancelled", 1]);
});

test("a late answer from a cancelled or abandoned recording never reaches the draft", async () => {
  for (const leave of ["cancel", "dispose"] as const) {
    const t = setup();
    await t.session.start();
    void t.session.stop();
    await settle();
    t.session[leave]();
    t.answers[0].resolve("cũ");
    await settle();
    assert.deepEqual([t.log.delivered, t.log.signals[0].aborted], [[], true]);
  }
});

test("an answer from an earlier recording does not overwrite the next one", async () => {
  const t = setup();
  await t.session.start();
  void t.session.stop();
  await settle();
  t.session.cancel();
  await t.session.start();
  t.answers[0].resolve("cũ");
  await settle();
  assert.deepEqual([t.phase(), t.log.delivered], ["recording", []]);
});

test("stops by itself at the limit, counting only recorded time", async () => {
  const t = setup();
  await t.session.start();
  await t.advance(30_000);
  t.session.pause();
  await t.advance(MAX_RECORDING_MS);
  assert.equal(t.phase(), "paused");
  t.session.resume();
  await t.advance(30_000);
  assert.equal(t.phase(), "recognizing");
  assert.match(t.session.getState().notice!, /giới hạn/);
});

test("a microphone that drops out keeps what was said", async () => {
  const t = setup();
  await t.session.start();
  t.interrupt();
  await settle();
  assert.equal(t.phase(), "recognizing");
});

test("silence and a tap too short are never uploaded", async () => {
  for (const bad of [{ durationMs: 100 }, { peak: 0 }]) {
    const t = setup(bad);
    await t.session.start();
    await t.session.stop();
    assert.deepEqual([t.phase(), t.log.sent, t.session.getState().failure?.retryable], ["error", 0, false]);
  }
});

test("a network failure keeps the recording and one retry sends it again", async () => {
  const t = setup();
  await t.session.start();
  void t.session.stop();
  await settle();
  t.answers[0].reject(new TypeError("fetch failed"));
  await settle();
  assert.equal(t.session.getState().failure?.retryable, true);
  void t.session.retry();
  void t.session.retry();
  await settle();
  assert.equal(t.log.sent, 2);
  t.answers[1].resolve("được");
  await settle();
  assert.deepEqual(t.log.delivered, ["được"]);
});

test("gives up on a request that takes too long", async () => {
  const t = setup();
  await t.session.start();
  void t.session.stop();
  await settle();
  await t.advance(REQUEST_TIMEOUT_MS);
  assert.deepEqual([t.phase(), t.log.signals[0].aborted], ["error", true]);
  assert.match(t.session.getState().failure!.message, /quá lâu/);
});

test("says what actually went wrong", () => {
  assert.match(describeError("open", { name: "NotAllowedError" }).message, /chưa cho phép/);
  assert.match(describeError("open", { name: "NotFoundError" }).message, /Không tìm thấy micrô/);
  assert.equal(describeError("send", { status: 404 }).retryable, false);
  assert.equal(describeError("send", { status: 503, message: "Bận" }).message, "Bận");
  assert.equal(describeError("send", { status: 429, message: "Nhanh quá" }).retryable, true);
  assert.equal(describeError("send", { status: 400, message: "Không nghe được" }).retryable, false);
});
