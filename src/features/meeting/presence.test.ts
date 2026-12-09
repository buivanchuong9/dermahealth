import assert from "node:assert/strict";
import test from "node:test";
import { presenceChanges } from "./presence.ts";

test("reports who joined and who left, in order", () => {
  assert.deepEqual(presenceChanges(["a", "b"], ["b", "c", "d"]), { joined: ["c", "d"], left: ["a"] });
});

test("reports nothing when the room did not change, whatever the order", () => {
  assert.deepEqual(presenceChanges(["a", "b"], ["b", "a"]), { joined: [], left: [] });
  assert.deepEqual(presenceChanges([], []), { joined: [], left: [] });
});
