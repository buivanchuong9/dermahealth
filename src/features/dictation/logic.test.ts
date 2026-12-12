import assert from "node:assert/strict";
import { test } from "node:test";
import { createSegmenter, encodeWav } from "./logic.ts";

const RATE = 1_000;
/** Một khối 100 ms với độ lớn cho trước. */
const block = (level: number) => new Float32Array(RATE / 10).fill(level);

function feed(levels: number[]) {
  const segmenter = createSegmenter(RATE);
  const cuts = levels.flatMap((level) => segmenter.push(block(level)) ?? []);
  const rest = segmenter.flush();
  return { cuts: cuts.map((c) => c.length), rest: rest?.length ?? 0 };
}
const times = (count: number, level: number) => Array<number>(count).fill(level);

test("cuts at a pause once the piece is long enough, losing nothing", () => {
  const { cuts, rest } = feed([...times(70, 0.2), ...times(10, 0.001), ...times(20, 0.2)]);
  assert.deepEqual(cuts, [7_700]);
  assert.equal(rest, 2_300);
});

test("does not cut a short piece at a pause", () => {
  assert.deepEqual(feed([...times(20, 0.2), ...times(10, 0.001)]), { cuts: [], rest: 3_000 });
});

test("cuts unbroken speech at its quietest point", () => {
  const levels = times(300, 0.2);
  levels[230] = 0.05;
  const { cuts, rest } = feed(levels);
  assert.deepEqual(cuts, [23_100]);
  assert.equal(rest, 6_900);
});

test("keeps very soft speech and drops pure silence", () => {
  assert.equal(feed(times(30, 0.006)).rest, 3_000);
  assert.equal(feed(times(30, 0)).rest, 0);
});

test("writes a 16 kHz mono PCM WAV", () => {
  const view = new DataView(encodeWav(new Float32Array([0, 1, -1, 2])));
  assert.equal(view.byteLength, 52);
  assert.equal(String.fromCharCode(...new Uint8Array(view.buffer, 0, 4)), "RIFF");
  assert.equal(view.getUint32(24, true), 16_000);
  assert.deepEqual([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true)), [0, 32767, -32768, 32767]);
});
