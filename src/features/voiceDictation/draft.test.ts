import assert from "node:assert/strict";
import { test } from "node:test";
import { formatElapsed, insertTranscript, swapPassage } from "./draft.ts";

const place = (draft: string, caret: number, words: string) => insertTranscript(draft, caret, words, 100)?.text;

test("dictation joins what was typed, before, after or in the middle", () => {
  assert.equal(place("", 0, "Da khô."), "Da khô.");
  assert.equal(place("Chị ơi,", 7, "da khô."), "Chị ơi, da khô.");
  assert.equal(place("Chị ơi, ", 8, "da khô."), "Chị ơi, da khô.");
  assert.equal(place("nhé chị", 0, "Hẹn thứ sáu"), "Hẹn thứ sáu nhé chị");
  assert.equal(place("Bệnh nhân , đã về", 10, "Lan"), "Bệnh nhân Lan, đã về");
  assert.equal(place("abc", 99, "d"), "abc d");
  assert.equal(insertTranscript("Chào", 4, "bạn", 100)?.caret, 8);
});

test("capitalises only the start of a sentence", () => {
  assert.equal(place("", 0, "da khô."), "Da khô.");
  assert.equal(place("Đã xem.", 7, "da khô."), "Đã xem. Da khô.");
  assert.equal(place("Chị ơi,", 7, "da khô."), "Chị ơi, da khô.");
  assert.equal(place("Còn...", 6, "ngứa"), "Còn... ngứa");
  assert.equal(place("", 0, "pH da bình thường"), "pH da bình thường");
});

test("nothing is cut to fit", () => {
  assert.equal(insertTranscript("12345", 5, "67890", 10), null);
});

test("swaps a passage only while it is there once and unedited", () => {
  assert.equal(swapPassage("A. Da khô. B", "Da khô.", "Ờm, da khô.", 100), "A. Ờm, da khô. B");
  assert.equal(swapPassage("A. Da rất khô.", "Da khô.", "x", 100), null);
  assert.equal(swapPassage("đau đau", "đau", "x", 100), null);
  assert.equal(swapPassage("abc", "abc", "quá dài", 3), null);
});

test("formats the recording clock", () => {
  assert.equal(formatElapsed(0), "0:00");
  assert.equal(formatElapsed(61_900), "1:01");
});
