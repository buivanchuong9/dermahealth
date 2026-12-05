import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVisitSheet, type SheetSource } from "./visitSheet.ts";

const visit = (patch: Partial<SheetSource> = {}): SheetSource => ({
    status: "confirmed",
    lateMinutes: null,
    preliminaryNote: null,
    tests: [],
    diagnosis: null,
    advice: null,
    medications: [],
    signature: null,
    history: [],
    ...patch,
  });

const states = (value: SheetSource) => buildVisitSheet(value).map((step) => step.state);

test("phiếu mới có đủ dòng và đang chờ check-in", () => {
  assert.deepEqual(states(visit()), ["current", ...Array(7).fill("pending")]);
  assert.ok(buildVisitSheet(visit()).every((step) => step.lines.length === 0));
});

test("check-in xong thì ghi người và giờ, bước khám là hiện tại", () => {
  const [checkIn, exam] = buildVisitSheet(
    visit({ status: "waiting", history: [{ status: "waiting", by: "Lễ tân A", at: "2026-12-05T08:00:00+07:00" }] }),
  );
  assert.equal(checkIn.state, "done");
  assert.equal(checkIn.by, "Lễ tân A");
  assert.equal(exam.state, "current");
});

test("kết luận không xét nghiệm, không thuốc thì ghi bỏ qua", () => {
  const sheet = buildVisitSheet(visit({ status: "awaiting_signature", diagnosis: "Viêm da" }));
  const byKey = Object.fromEntries(sheet.map((step) => [step.key, step]));
  assert.deepEqual(byKey.test_order.lines, ["Không chỉ định"]);
  assert.deepEqual(byKey.prescription.lines, ["Không kê đơn"]);
  assert.equal(byKey.diagnosis.state, "done");
  assert.equal(byKey.signature.state, "current");
});

test("lịch đã hủy không có bước hiện tại", () => {
  assert.ok(!states(visit({ status: "cancelled" })).includes("current"));
});
