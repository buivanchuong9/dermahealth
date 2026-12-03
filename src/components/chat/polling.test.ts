import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPoller, type PollerEnvironment } from './polling.ts';

function fakeEnvironment() {
  let visible = true;
  let listener = () => {};
  let timers: Array<{ id: number; callback: () => void; ms: number }> = [];
  let nextId = 1;
  const environment: PollerEnvironment = {
    isVisible: () => visible,
    onVisibilityChange(next) {
      listener = next;
      return () => {
        listener = () => {};
      };
    },
    setTimer(callback, ms) {
      timers.push({ id: nextId, callback, ms });
      return nextId++;
    },
    clearTimer(handle) {
      timers = timers.filter((timer) => timer.id !== handle);
    },
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return {
    environment,
    pending: () => timers.map((timer) => timer.ms),
    async advance() {
      const due = timers;
      timers = [];
      due.forEach((timer) => timer.callback());
      await settle();
    },
    async setVisible(value: boolean) {
      visible = value;
      listener();
      await settle();
    },
    settle,
  };
}

for (const status of [401, 403, 404]) {
  test(`stops for good on ${status}`, async () => {
    const env = fakeEnvironment();
    let calls = 0;
    let fatal = 0;
    const poller = createPoller(
      async () => {
        calls += 1;
        throw Object.assign(new Error('PORTAL_MISMATCH'), { status });
      },
      { environment: env.environment, onFatal: () => (fatal += 1) },
    );
    await env.settle();
    assert.deepEqual(env.pending(), []);
    // Neither time, coming back to the tab nor a nudge restarts it.
    await env.advance();
    await env.setVisible(false);
    await env.setVisible(true);
    poller.poke();
    await env.settle();
    assert.equal(calls, 1);
    assert.equal(fatal, 1);
  });
}

test('polls every 7 seconds while visible and not at all while hidden', async () => {
  const env = fakeEnvironment();
  let calls = 0;
  const poller = createPoller(async () => void (calls += 1), { environment: env.environment });
  await env.settle();
  assert.deepEqual(env.pending(), [7000]);
  await env.advance();
  assert.equal(calls, 2);

  await env.setVisible(false);
  assert.deepEqual(env.pending(), []);
  poller.poke();
  await env.settle();
  assert.equal(calls, 2);

  await env.setVisible(true);
  assert.equal(calls, 3);
  assert.deepEqual(env.pending(), [7000]);
  poller.stop();
  assert.deepEqual(env.pending(), []);
});

test('backs off on other errors and recovers', async () => {
  const env = fakeEnvironment();
  let fail = true;
  const poller = createPoller(
    async () => {
      if (fail) throw Object.assign(new Error('busy'), { status: 429 });
    },
    { environment: env.environment },
  );
  await env.settle();
  assert.deepEqual(env.pending(), [14000]);
  await env.advance();
  assert.deepEqual(env.pending(), [28000]);
  fail = false;
  await env.advance();
  assert.deepEqual(env.pending(), [7000]);
  poller.stop();
});

test('never overlaps requests', async () => {
  const env = fakeEnvironment();
  let running = 0;
  let max = 0;
  let calls = 0;
  let release = () => {};
  const poller = createPoller(
    async () => {
      calls += 1;
      max = Math.max(max, ++running);
      await new Promise<void>((resolve) => (release = resolve));
      running -= 1;
    },
    { environment: env.environment },
  );
  poller.poke();
  poller.poke();
  assert.equal(calls, 1);
  release();
  await env.settle();
  assert.equal(calls, 2);
  assert.equal(max, 1);
  poller.stop();
  release();
});
