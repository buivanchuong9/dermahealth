import assert from "node:assert/strict";
import test from "node:test";
import { baseTitle, createAttention, titleWith } from "./counts.ts";

test("adds the count to the tab title and removes it again", () => {
  assert.equal(titleWith("DermaHealth", 0), "DermaHealth");
  assert.equal(titleWith("DermaHealth", 3), "(3) DermaHealth");
  assert.equal(titleWith("DermaHealth", 250), "(99+) DermaHealth");
  assert.equal(titleWith("(3) DermaHealth", 5), "(5) DermaHealth");
  assert.equal(baseTitle("📞 Cuộc gọi đến · (2) DermaHealth"), "DermaHealth");
});

test("a ringing call is named in the title", () => {
  assert.equal(titleWith("DermaHealth", 1, true), "📞 Cuộc gọi đến · (1) DermaHealth");
});

test("sums sources, tells listeners only about real changes, and forgets cleared sources", () => {
  const attention = createAttention();
  let heard = 0;
  const stop = attention.subscribe(() => (heard += 1));
  attention.set("inbox", 2);
  attention.set("inbox", 2);
  attention.set("bell", 3);
  assert.equal(attention.total(), 5);
  assert.equal(heard, 2);
  attention.set("inbox", 0);
  assert.equal(attention.total(), 3);
  assert.equal(attention.get("inbox"), 0);
  stop();
  attention.set("bell", 0);
  assert.equal(heard, 3);
});

test("ignores nonsense counts", () => {
  const attention = createAttention();
  attention.set("x", -4);
  attention.set("y", Number.NaN);
  assert.equal(attention.total(), 0);
});
