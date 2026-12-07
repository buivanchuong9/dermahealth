/** Types and wording of calibrated 2D measurements. No React, so it is testable. */

export type CalibrationStatus = "VALID" | "LOW" | "INVALID" | "NONE";
export type Reliability = "ESTIMATE" | "LOW" | "PIXEL_ONLY";
export type MetricKey = "areaCm2" | "lengthMm" | "widthMm" | "perimeterMm";

export interface Calibration {
  method: "NONE" | "ARUCO_MARKER";
  status: CalibrationStatus;
  issues: string[];
  correction?: "PLANAR_HOMOGRAPHY" | "AFFINE_SCALE";
  markerId?: number;
  markerSizeMm?: number;
  markerSidePx?: number;
  pxPerMm?: number;
  angleDeviationDeg?: number;
}

export interface PhotoQuality {
  blocking: string[];
  warnings: string[];
  width: number;
  height: number;
  sharpness: number;
  brightness: number;
}

export interface Measurements {
  version: string;
  pixel: { area: number; length: number; width: number };
  physical:
    | (Record<MetricKey, number> & { equivalentDiameterMm: number })
    | null;
  uncertainty: { areaCm2: number; lengthMm: number; widthMm: number; note: string } | null;
  reliability: Reliability;
  warnings: string[];
}

export interface MeasurementPreview {
  calibration: Calibration;
  quality: PhotoQuality;
  measurements: Measurements;
}

export interface Measurement extends MeasurementPreview {
  id: string;
  observationId: string;
  sourceAssetId: string;
  revision: number;
  segmentationMethod: string;
  maskEdited: boolean;
  cardSizeConfirmed: boolean;
  algorithmVersion: string;
  createdBy: string;
  createdByRole: "DOCTOR" | "PATIENT" | "NURSE";
  confirmedBy: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface MetricChange {
  key: MetricKey;
  unit: "mm" | "cm²";
  baseline: number | null;
  current: number | null;
  absoluteChange: number | null;
  reductionPercent: number | null;
  withinUncertainty: boolean | null;
  missingReason: string | null;
}

export interface VisitComparison {
  comparable: boolean;
  reason: string | null;
  lowConfidence: boolean;
  unconfirmed: boolean;
  changes: MetricChange[];
}

export interface MeasurementVisit {
  observationId: string;
  capturedAt: string;
  accepted: Measurement | null;
  revisions: Measurement[];
  comparison: VisitComparison | null;
}

export interface MeasurementSeries {
  baselineObservationId: string | null;
  notes: string[];
  visits: MeasurementVisit[];
}

export const METRIC_LABEL: Record<MetricKey, string> = {
  areaCm2: "Diện tích 2D",
  lengthMm: "Chiều dài lớn nhất",
  widthMm: "Chiều rộng vuông góc",
  perimeterMm: "Chu vi",
};

export const CALIBRATION_LABEL: Record<CalibrationStatus, string> = {
  VALID: "Thẻ đo đạt",
  LOW: "Thẻ đo kém tin cậy",
  INVALID: "Thẻ đo không dùng được",
  NONE: "Không có thẻ đo",
};

export const RELIABILITY_LABEL: Record<Reliability, string> = {
  ESTIMATE: "Ước tính theo thẻ đo",
  LOW: "Ước tính, độ tin cậy thấp",
  PIXEL_ONLY: "Chỉ theo điểm ảnh",
};

export const formatValue = (value: number | null | undefined, unit = ""): string =>
  value === null || value === undefined
    ? "—"
    : `${value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;

/** reductionPercent is (baseline − current) / baseline, so positive means smaller. */
export function percentText(reductionPercent: number | null): string {
  if (reductionPercent === null) return "—";
  if (reductionPercent === 0) return "Không đổi";
  return `${reductionPercent > 0 ? "Giảm" : "Tăng"} ${formatValue(Math.abs(reductionPercent))}%`;
}

/** absoluteChange is baseline − current; shown with the sign a reader expects. */
export function differenceText(change: MetricChange): string {
  if (change.absoluteChange === null) return "—";
  if (change.absoluteChange === 0) return `0 ${change.unit}`;
  const sign = change.absoluteChange > 0 ? "−" : "+";
  return `${sign}${formatValue(Math.abs(change.absoluteChange), change.unit)}`;
}

export const metricChange = (comparison: VisitComparison | null | undefined, key: MetricKey) =>
  comparison?.changes.find((change) => change.key === key);

/** Only calibrated visits belong on the chart: pixel counts are not comparable. */
export const chartPoints = (visits: MeasurementVisit[]) =>
  visits.flatMap((visit) => {
    const physical = visit.accepted?.measurements.physical;
    return physical
      ? [{ x: Date.parse(visit.capturedAt), y: physical.areaCm2, observationId: visit.observationId }]
      : [];
  });

/** The visit shown against the baseline: the newest later one that has a measurement. */
export function currentVisit(series: MeasurementSeries, chosen?: string) {
  const baseline = series.visits.findIndex((v) => v.observationId === series.baselineObservationId);
  if (baseline < 0) return undefined;
  const later = series.visits.slice(baseline + 1).filter((visit) => visit.accepted);
  return later.find((visit) => visit.observationId === chosen) ?? later[later.length - 1];
}
