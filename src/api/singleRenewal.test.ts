import assert from "node:assert/strict";
import test from "node:test";
import { endsSession, singleRenewal, type Locks } from "./singleRenewal.ts";

/** A lock shared by two "tabs", granting one holder at a time. */
function browserLocks(): Locks {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    request<T>(_name: string, run: () => Promise<T>) {
      const next = tail.then(run, run);
      tail = next.catch(() => undefined);
      return next;
    },
  };
}

test("callers in one tab and other tabs never renew at the same time", async () => {
  let running = 0;
  let most = 0;
  let calls = 0;
  const run = async () => {
    calls += 1;
    most = Math.max(most, ++running);
    await new Promise((done) => setTimeout(done, 5));
    running -= 1;
    return calls;
  };
  const locks = browserLocks();
  const first = singleRenewal(run, locks);
  const second = singleRenewal(run, locks);
  await Promise.all([first(), first(), first(), second(), second()]);
  assert.equal(calls, 2);
  assert.equal(most, 1);
  await first();
  assert.equal(calls, 3);
});

test("a failed renewal does not block the next one", async () => {
  let fail = true;
  const renew = singleRenewal(async () => {
    if (fail) throw new Error("429");
    return "ok";
  }, browserLocks());
  await assert.rejects(renew());
  fail = false;
  assert.equal(await renew(), "ok");
});

test("only a refused session signs the user out", () => {
  assert.deepEqual([401, 403, 429, 500, 502].map(endsSession), [true, true, false, false, false]);
});
