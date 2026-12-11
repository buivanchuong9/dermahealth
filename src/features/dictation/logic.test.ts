import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeWav, mergeSuggestion } from "./logic.ts";

const medication = (name: string, durationDays: number | null) => ({
  name,
  dose: "",
  frequency: "",
  instructions: "",
  durationDays,
});

test("dictation is added after what the doctor wrote", () => {
  const merged = mergeSuggestion(
    { diagnosis: "Chàm", advice: "", medications: [{ name: "Cetirizine", durationDays: 5 }] },
    { diagnosis: "Vảy nến", advice: "Tái khám sau 2 tuần", medications: [medication("cetirizine ", 30), medication("Clobetasol", null)] },
  );
  assert.equal(merged.diagnosis, "Chàm\nVảy nến");
  assert.equal(merged.advice, "Tái khám sau 2 tuần");
  assert.deepEqual(merged.medications?.map((m) => [m.name, m.durationDays]), [["Cetirizine", 5], ["Clobetasol", undefined]]);
});

test("writes a 16 kHz mono PCM WAV", () => {
  const view = new DataView(encodeWav(new Float32Array([0, 1, -1, 2])));
  assert.equal(view.byteLength, 52);
  assert.equal(String.fromCharCode(...new Uint8Array(view.buffer, 0, 4)), "RIFF");
  assert.equal(view.getUint32(24, true), 16_000);
  assert.deepEqual([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true)), [0, 32767, -32768, 32767]);
});
