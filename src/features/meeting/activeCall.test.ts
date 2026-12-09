import assert from "node:assert/strict";
import { test } from "node:test";
import { callPath, claimOf, miniVisible, sameCall, shouldResume, type CallRef } from "./activeCall.ts";

const a: CallRef = { kind: "appointment", id: "apt-1" };
const chat: CallRef = { kind: "chat", id: "apt-1" };

test("an appointment call and a chat call with the same id are different calls", () => {
  assert.equal(sameCall(a, chat), false);
  assert.equal(sameCall(a, { ...a }), true);
  assert.equal(sameCall(null, a), false);
});

test("a screen attaches to its own running call and never takes over another", () => {
  assert.equal(claimOf(null, false, a), "free");
  assert.equal(claimOf(a, false, chat), "free"); // nothing is connected any more
  assert.equal(claimOf(a, true, a), "this");
  assert.equal(claimOf(a, true, chat), "other");
});

test("the mini panel shows exactly when a call runs somewhere else", () => {
  assert.equal(miniVisible(a, true, "/app/dashboard"), true);
  assert.equal(miniVisible(a, true, "/app/records/9"), true);
  assert.equal(miniVisible(a, true, callPath(a)), false);
  assert.equal(miniVisible(a, true, `${callPath(a)}/`), false);
  assert.equal(miniVisible(a, false, "/app/dashboard"), false);
  assert.equal(miniVisible(null, true, "/app/dashboard"), false);
  // another call's screen is "elsewhere" for this one
  assert.equal(miniVisible(a, true, callPath(chat)), true);
});

test("only a lost room is rejoined, and only once", () => {
  assert.equal(shouldResume("ended", true, false), true);
  assert.equal(shouldResume("ended", true, true), false);
  assert.equal(shouldResume("left", true, false), false);
  assert.equal(shouldResume("lost", true, false), false);
  assert.equal(shouldResume("ended", false, false), false);
});
