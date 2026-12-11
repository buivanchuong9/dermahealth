import assert from "node:assert/strict";
import { test } from "node:test";
import { createNoiseFilter } from "./controller.ts";

function setup({ supported = true, enabled = true, fails = false } = {}) {
  const log: string[] = [];
  let stored = enabled;
  let broke: (error: unknown) => void = () => undefined;
  let hold: Promise<void> | null = null;
  const filter = createNoiseFilter<string>({
    supported,
    createProcessor: async (onFailure) => {
      await hold;
      if (fails) throw new Error("no model");
      broke = onFailure;
      log.push("create");
      return "processor";
    },
    discard: () => log.push("discard"),
    preference: { read: () => stored, write: (next) => (stored = next) },
  });
  const track = {
    setProcessor: async () => void log.push("set"),
    stopProcessor: async () => void log.push("stop"),
  };
  return {
    filter,
    track,
    log,
    stored: () => stored,
    breakProcessor: () => broke(new Error("crashed")),
    delay() {
      let release = () => {};
      hold = new Promise<void>((resolve) => (release = resolve));
      return () => release();
    },
  };
}

test("filters a new microphone once", async () => {
  const { filter, track, log } = setup();
  assert.equal(filter.status(), "idle");
  await filter.attach(track);
  await filter.attach(track);
  assert.equal(filter.status(), "on");
  assert.deepEqual(log, ["create", "set"]);
});

test("a filter that cannot start leaves the microphone alone", async () => {
  const { filter, track, log } = setup({ fails: true });
  await filter.attach(track);
  assert.equal(filter.status(), "unavailable");
  assert.deepEqual(log, []);
});

test("an unsupported browser never builds one", async () => {
  const { filter, track, log } = setup({ supported: false });
  await filter.attach(track);
  assert.equal(filter.status(), "unavailable");
  assert.deepEqual(log, []);
});

test("switching off and on is remembered and applied to the live microphone", async () => {
  const { filter, track, log, stored } = setup();
  await filter.attach(track);
  await filter.setEnabled(false);
  assert.equal(filter.status(), "off");
  assert.equal(stored(), false);
  await filter.setEnabled(true);
  assert.equal(filter.status(), "on");
  assert.deepEqual(log, ["create", "set", "stop", "create", "set"]);
});

test("a processor that crashes during the call is taken off", async () => {
  const { filter, track, log, breakProcessor } = setup();
  await filter.attach(track);
  breakProcessor();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(filter.status(), "unavailable");
  assert.equal(log.at(-1), "stop");
});

test("a processor that arrives after the call ended is discarded", async () => {
  const { filter, track, log, delay } = setup();
  const release = delay();
  const attached = filter.attach(track);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(filter.status(), "starting");
  filter.detach();
  release();
  await attached;
  assert.equal(filter.status(), "idle");
  assert.deepEqual(log, ["create", "discard"]);
});
