import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boxFromDrag,
  changeText,
  comparableVisits,
  isPending,
  normalisedPoint,
  photoSelectionError,
  physicalScales,
  preferredReconstruction,
  progressVerdict,
  visitsNeedingModel,
  type Reconstruction,
} from "./logic.ts";

const item = (over: Partial<Reconstruction>): Reconstruction =>
  ({
    id: "r",
    observationId: "o1",
    sourceAssetId: "a1",
    status: "COMPLETED",
    capturedAt: "2026-01-01",
    createdAt: "2026-01-01",
    viewStateUpdatedAt: null,
    metadata: null,
    ...over,
  }) as Reconstruction;

const jpeg = { type: "image/jpeg", size: 1000 };

test("a visit takes one to three supported photos under 10 MB", () => {
  assert.equal(photoSelectionError([jpeg, jpeg, jpeg]), null);
  assert.ok(photoSelectionError([]));
  assert.ok(photoSelectionError([jpeg, jpeg, jpeg, jpeg]));
  assert.ok(photoSelectionError([{ type: "image/gif", size: 10 }]));
  assert.ok(photoSelectionError([{ type: "image/png", size: 11 * 1024 * 1024 }]));
});

test("pointer positions are normalised and clamped to the photo", () => {
  const box = { left: 10, top: 20, width: 100, height: 50 };
  assert.deepEqual(normalisedPoint({ x: 60, y: 45 }, box), { x: 0.5, y: 0.5 });
  assert.deepEqual(normalisedPoint({ x: 0, y: 999 }, box), { x: 0, y: 1 });
});

test("the last viewed model wins over a newer one", () => {
  const viewed = item({ id: "old", viewStateUpdatedAt: "2026-03-01" });
  const newer = item({ id: "new", createdAt: "2026-02-01" });
  assert.equal(preferredReconstruction([newer, viewed], "o1")?.id, "old");
  assert.equal(preferredReconstruction([newer, viewed], "missing"), undefined);
});

test("only finished visits are comparable, in date order", () => {
  const visits = comparableVisits([
    item({ id: "b", observationId: "o2", capturedAt: "2026-02-01" }),
    item({ id: "a" }),
    item({ id: "c", observationId: "o3", status: "FAILED" }),
  ]);
  assert.deepEqual(visits.map((v) => v.id), ["a", "b"]);
  assert.equal(isPending(item({ status: "QUEUED" })), true);
});

test("change wording never hides a missing value", () => {
  assert.equal(changeText(null), "Không tính được");
  assert.equal(changeText(40), "Giảm 40%");
  assert.equal(changeText(-5), "Tăng 5%");
});

test("models are only rescaled when both are calibrated", () => {
  const mm = (value: number | null) => item({ metadata: { mmPerModelUnit: value } });
  assert.deepEqual(physicalScales(mm(200), mm(100)), [1, 0.5]);
  assert.deepEqual(physicalScales(mm(200), mm(null)), [1, 1]);
});

test("a dragged box is ordered, and a tap is not a box", () => {
  assert.deepEqual(boxFromDrag({ x: 0.6, y: 0.7 }, { x: 0.2, y: 0.3 }), [0.2, 0.3, 0.6, 0.7]);
  assert.equal(boxFromDrag({ x: 0.5, y: 0.5 }, { x: 0.505, y: 0.9 }), undefined);
});

test("only usable photos without a model are built automatically", () => {
  const visit = (id: string, imageQualityStatus = "GOOD", type = "ORIGINAL") => ({
    id,
    imageQualityStatus,
    imageAssets: [{ type }],
  });
  const visits = [visit("o1"), visit("o2"), visit("o3", "UNUSABLE"), visit("o4", "GOOD", "THUMBNAIL")];
  assert.deepEqual(visitsNeedingModel(visits, [item({ observationId: "o1" })]).map((v) => v.id), ["o2"]);
});

test("better or worse is only claimed from a physical area change", () => {
  const verdict = (reductionPercent: number | null) =>
    progressVerdict({
      comparable: reductionPercent !== null,
      lowConfidence: false,
      notes: [],
      changes: [{ key: "areaCm2", unit: "cm²", previous: 4, current: 2, reductionPercent, missingReason: null }],
    });
  assert.equal(verdict(50).type, "success");
  assert.equal(verdict(-10).type, "warning");
  assert.match(verdict(9.9).title, /chưa thay đổi rõ/);
  assert.match(verdict(null).title, /Chưa đủ cơ sở/);
});
