import assert from "node:assert/strict";
import { test } from "node:test";
import { canShareScreen, screenShareFailureOf, screenCaptureOptions } from "./screenShare.ts";

const named = (name: string, message = "") => Object.assign(new Error(message), { name });

test("a browser without getDisplayMedia cannot share", () => {
  assert.equal(canShareScreen({}), false);
  assert.equal(canShareScreen(undefined), false);
  assert.equal(canShareScreen({ getDisplayMedia: () => undefined }), true);
});

test("closing the picker or a refusal is 'declined', never a success", () => {
  assert.equal(screenShareFailureOf(named("NotAllowedError", "Permission denied")), "declined");
  assert.equal(screenShareFailureOf(named("AbortError")), "declined");
});

test("a server that has not admitted the connection is told apart", () => {
  assert.equal(screenShareFailureOf(new Error("publication of local track timed out, no response from server")), "not_admitted");
  assert.equal(screenShareFailureOf(named("NotAllowedError", "not allowed to publish tracks")), "not_admitted");
});

test("unsupported and unknown failures", () => {
  assert.equal(screenShareFailureOf(named("NotSupportedError")), "unsupported");
  assert.equal(screenShareFailureOf(new Error("boom")), "failed");
});

test("asks for the sound, and for the computer's only when the call's own can be left out", () => {
  const modern = screenCaptureOptions({ restrictOwnAudio: true });
  assert.equal(modern.systemAudio, "include");
  assert.equal(modern.audio.restrictOwnAudio, true);
  const older = screenCaptureOptions({});
  assert.equal(older.systemAudio, "exclude");
  assert.equal("restrictOwnAudio" in older.audio, false);
  assert.equal(older.audio.echoCancellation, false);
});
