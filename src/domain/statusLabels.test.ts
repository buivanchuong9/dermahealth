import assert from "node:assert/strict";
import test from "node:test";
import { statusLabel, statusMeta } from "./statusLabels.ts";

test("names the appointment statuses in Vietnamese", () => {
  assert.equal(statusLabel("upcoming"), "Sắp tới");
  assert.equal(statusLabel("cancelled"), "Đã hủy");
  assert.equal(statusLabel("done"), "Đã khám");
  assert.equal(statusLabel("missed"), "Vắng mặt");
});

test("accepts the code however it is written", () => {
  assert.equal(statusLabel("In Progress"), "Đang thực hiện");
  assert.equal(statusLabel("result-ready"), "Đã có kết quả");
});

test("gives nothing for a code nobody has described, never the raw code", () => {
  assert.equal(statusLabel("quantum_flux"), null);
  assert.equal(statusMeta(""), null);
  assert.equal(statusMeta(undefined), null);
});

test("an already Vietnamese status is not touched here", () => {
  assert.equal(statusLabel("Đã đồng ý"), null);
});
