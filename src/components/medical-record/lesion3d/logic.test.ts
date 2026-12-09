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
  calibrationOf,
  classifyTrend,
  reductionOf,
  areaSeries,
  TREND_TITLE,
  comparisonStatus,
  lengthText,
  areaText,
  daysBetween,
  elapsedText,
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

const reading = { lengthMm: 20, widthMm: 15, areaCm2: 2 };
const visit = (physical: typeof reading | null, reliability: "ESTIMATE" | "LOW" | "PIXEL_ONLY" = "ESTIMATE") =>
  item({ measurements: { pixel: { length: 900, width: 700, area: 500000 }, physical, reliability } });
const changes = (reductionPercent: number | null, previous: number | null = 4, current: number | null = 2) => ({
  comparable: reductionPercent !== null,
  lowConfidence: false,
  notes: [],
  changes: [{ key: "areaCm2" as const, unit: "cm²", previous, current, reductionPercent, missingReason: null }],
});

test("pixel-only or unusable readings are never a physical calibration", () => {
  assert.equal(calibrationOf(visit(null, "PIXEL_ONLY")).state, "unavailable");
  assert.equal(calibrationOf(visit(reading, "PIXEL_ONLY")).state, "unavailable");
  assert.equal(calibrationOf(visit({ ...reading, areaCm2: -1 })).state, "unavailable");
  assert.equal(calibrationOf(visit(reading)).state, "valid");
  assert.equal(calibrationOf(visit(reading, "LOW")).state, "low");
});

test("a physical comparison needs a valid scale in both visits", () => {
  const ok = visit(reading);
  const none = visit(null, "PIXEL_ONLY");
  for (const [a, b] of [[ok, none], [none, ok], [none, none]]) {
    const status = comparisonStatus(a, b, changes(50));
    assert.equal(status.kind, "unavailable");
  }
  assert.equal((comparisonStatus(ok, none, changes(50)) as { reason: string }).reason, "one");
  assert.equal((comparisonStatus(none, none, changes(50)) as { reason: string }).reason, "none");
});

test("trend statuses follow the area change relative to the initial area", () => {
  assert.equal(classifyTrend(12, 4.2), "shrinking");
  assert.equal(classifyTrend(10, 8), "slightlySmaller");
  assert.equal(classifyTrend(10, 9.5), "stable");
  assert.equal(classifyTrend(10, 12), "larger");
  assert.equal(classifyTrend(2, 0.05), "nearZero");
  assert.equal(classifyTrend(2, 0), "empty");
  assert.equal(classifyTrend(0, 3), null);
  assert.equal(reductionOf(12, 4.2), 65);
  assert.equal(reductionOf(0, 0), null);
  assert.equal(reductionOf(null, 3), null);
});

test("wording is neutral and never claims healing", () => {
  const ok = visit(reading);
  const done = comparisonStatus(ok, ok, changes(65, 12, 4.2));
  assert.equal(done.kind === "measured" && done.percent, 65);
  assert.equal(done.kind === "measured" && done.difference, -7.8);
  for (const text of Object.values(TREND_TITLE)) assert.doesNotMatch(text, /khỏi|lành|hồi phục|xấu đi/);
  const empty = comparisonStatus(ok, ok, changes(100, 4, 0));
  assert.equal(empty.kind === "measured" && empty.trend, "empty");
  assert.equal(empty.kind === "measured" && empty.low, true);
});

test("a missing or zero initial area gives no percentage", () => {
  const ok = visit(reading);
  assert.equal(comparisonStatus(ok, ok, changes(null, null, 2)).kind, "unavailable");
  assert.equal(comparisonStatus(ok, ok, changes(null, 0, 2)).kind, "unavailable");
  assert.equal(comparisonStatus(ok, ok, undefined).kind, "unavailable");
});

test("the trend series never turns a missing measurement into zero", () => {
  const v = (id: string, over: Partial<Reconstruction>) => item({ id, ...over });
  const measured = (area: number, version = "2") =>
    ({ measurements: { version, physical: { ...reading, areaCm2: area }, reliability: "ESTIMATE" } }) as Partial<Reconstruction>;
  const series = areaSeries([
    v("a", measured(5)),
    v("b", { measurements: { pixel: { length: 1, width: 1, area: 9 }, physical: null, reliability: "PIXEL_ONLY", version: "2" } }),
    v("c", measured(3, "1")),
    v("d", measured(2)),
  ]);
  assert.deepEqual(series.map((p) => p.areaCm2), [5, null, null, 2]);
});

test("lengths read in the unit a ruler would show", () => {
  assert.equal(lengthText(8), "8 mm");
  assert.equal(lengthText(23.4), "2,3 cm");
  assert.equal(areaText(4.256), "4,3 cm²");
  assert.equal(areaText(0.456), "0,46 cm²");
});

test("elapsed time is plain language", () => {
  assert.equal(daysBetween("2026-12-01", "2026-12-08"), 7);
  assert.equal(elapsedText(7), "7 ngày");
  assert.equal(elapsedText(28), "4 tuần");
  assert.equal(elapsedText(90), "3 tháng");
});
