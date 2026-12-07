import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chartPoints,
  currentVisit,
  differenceText,
  percentText,
  type MeasurementSeries,
  type MeasurementVisit,
  type MetricChange,
} from "./logic.ts";

const visit = (id: string, day: number, area?: number | null): MeasurementVisit => ({
  observationId: id,
  capturedAt: `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`,
  revisions: [],
  comparison: null,
  accepted:
    area === undefined
      ? null
      : ({ measurements: { physical: area === null ? null : { areaCm2: area } } } as never),
});

test("percentage wording follows the sign of the reduction", () => {
  assert.equal(percentText(40.5), "Giảm 40,5%");
  assert.equal(percentText(-12), "Tăng 12%");
  assert.equal(percentText(0), "Không đổi");
  assert.equal(percentText(null), "—");
});

test("absolute change reads as current minus baseline", () => {
  const change = { absoluteChange: 1.25, unit: "cm²" } as MetricChange;
  assert.equal(differenceText(change), "−1,25 cm²");
  assert.equal(differenceText({ ...change, absoluteChange: -2 }), "+2 cm²");
  assert.equal(differenceText({ ...change, absoluteChange: null }), "—");
});

test("only calibrated visits are charted", () => {
  const points = chartPoints([visit("a", 1, 4), visit("b", 2, null), visit("c", 3), visit("d", 4, 2)]);
  assert.deepEqual(
    points.map((point) => [point.observationId, point.y]),
    [["a", 4], ["d", 2]],
  );
});

test("the current visit is the newest measured one after the baseline", () => {
  const series: MeasurementSeries = {
    baselineObservationId: "b",
    notes: [],
    visits: [visit("a", 1, 9), visit("b", 2, 4), visit("c", 3, 3), visit("d", 4)],
  };
  assert.equal(currentVisit(series)?.observationId, "c");
  assert.equal(currentVisit(series, "a")?.observationId, "c");
  assert.equal(currentVisit({ ...series, baselineObservationId: null }), undefined);
});
