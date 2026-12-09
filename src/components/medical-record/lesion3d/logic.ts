// Pure rules of the 3D lesion feature (no React, no DOM), shared with tests.

export interface CameraView {
  position: number[];
  target: number[];
  up: number[];
  zoom: number;
  reliefWeight: number;
  showMask: boolean;
  wireframe: boolean;
}

export interface Reconstruction {
  id: string;
  lesionId: string;
  observationId: string;
  capturedAt: string;
  sourceAssetId: string;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  segmentationMethod: string;
  maskEdited: boolean;
  requestedBy: string;
  metadata: {
    geometrySource?: string;
    geometryCategory?: "IMAGE_DERIVED_2_5D" | "CALIBRATED_2_5D";
    meshCheck?: { valid: boolean };
    mmPerModelUnit?: number | null;
    textureWidth?: number;
    textureHeight?: number;
    triangleCount?: number;
    modelBytes?: number;
    durationMs?: number;
    fallbackReason?: string;
  } | null;
  quality: { warnings?: string[] } | null;
  calibration: { method?: string; pxPerMm?: number } | null;
  measurements: {
    version?: string;
    pixel?: { length: number; width: number; area: number };
    physical?: { lengthMm: number; widthMm: number; areaCm2: number } | null;
    reliability?: "ESTIMATE" | "LOW" | "PIXEL_ONLY";
    warnings?: string[];
  } | null;
  failureReason: string | null;
  canRetry: boolean;
  viewState: CameraView | null;
  viewStateUpdatedAt: string | null;
  createdAt: string;
}

export interface ReconstructionComparison {
  previous: Reconstruction;
  current: Reconstruction;
  measurements: {
    comparable: boolean;
    lowConfidence: boolean;
    changes: Array<{
      key: "areaCm2" | "lengthMm" | "widthMm";
      unit: string;
      previous: number | null;
      current: number | null;
      reductionPercent: number | null;
      missingReason: string | null;
    }>;
    notes: string[];
  };
}

export interface SegmentationPoint {
  x: number;
  y: number;
  label: 0 | 1;
}

export const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Returns what is wrong with a visit's photos, or null when they can be sent. */
export function photoSelectionError(files: ReadonlyArray<{ type: string; size: number }>): string | null {
  if (files.length === 0) return "Hãy chọn ít nhất một ảnh.";
  if (files.length > MAX_PHOTOS) return `Tối đa ${MAX_PHOTOS} ảnh cho một lần khám.`;
  if (files.some((file) => !PHOTO_TYPES.has(file.type))) return "Ảnh phải là JPEG, PNG hoặc WebP.";
  if (files.some((file) => file.size === 0 || file.size > MAX_PHOTO_BYTES)) {
    return "Mỗi ảnh phải nhỏ hơn 10 MB.";
  }
  return null;
}

/** A pointer position as 0..1 of the displayed photo. */
export function normalisedPoint(
  client: { x: number; y: number },
  box: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  const unit = (value: number) => Math.min(1, Math.max(0, value));
  return {
    x: unit((client.x - box.left) / box.width),
    y: unit((client.y - box.top) / box.height),
  };
}

export const isPending = (item: Reconstruction) =>
  item.status === "QUEUED" || item.status === "PROCESSING";

const recency = (item: Reconstruction) => item.viewStateUpdatedAt ?? item.createdAt;

/** What to show for a visit: the model last looked at, else the newest. */
export function preferredReconstruction(
  items: Reconstruction[],
  observationId: string,
  sourceAssetId?: string,
): Reconstruction | undefined {
  return items
    .filter(
      (item) =>
        item.observationId === observationId &&
        (!sourceAssetId || item.sourceAssetId === sourceAssetId),
    )
    .sort((a, b) => recency(b).localeCompare(recency(a)))[0];
}

/** One finished model per visit, oldest visit first. */
export function comparableVisits(items: Reconstruction[]): Reconstruction[] {
  const done = items.filter((item) => item.status === "COMPLETED");
  return [...new Set(done.map((item) => item.observationId))]
    .map((observationId) => preferredReconstruction(done, observationId)!)
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
}

export function changeText(reductionPercent: number | null): string {
  if (reductionPercent === null) return "Không tính được";
  if (reductionPercent === 0) return "Không đổi";
  return reductionPercent > 0 ? `Giảm ${reductionPercent}%` : `Tăng ${-reductionPercent}%`;
}

/** Scale that puts two calibrated models in the same physical units. */
export function physicalScales(previous: Reconstruction, current: Reconstruction): [number, number] {
  const a = previous.metadata?.mmPerModelUnit;
  const b = current.metadata?.mmPerModelUnit;
  if (!a || !b) return [1, 1];
  const reference = Math.max(a, b);
  return [a / reference, b / reference];
}

export const SEGMENTATION_LABEL: Record<string, string> = {
  "redness-seed+sam2": "Tự động (vùng đỏ + SAM 2)",
  "sam2-prompted": "SAM 2 theo khung hoặc điểm bấm",
  "grabcut-fallback": "GrabCut (dự phòng)",
  manual: "Vẽ tay",
};

/** x0, y0, x1, y1 as fractions of the photo. */
export type SegmentationBox = [number, number, number, number];

/** The dragged rectangle, or nothing for a tap or a sliver the server would refuse. */
export function boxFromDrag(
  from: { x: number; y: number },
  to: { x: number; y: number },
): SegmentationBox | undefined {
  const box: SegmentationBox = [
    Math.min(from.x, to.x),
    Math.min(from.y, to.y),
    Math.max(from.x, to.x),
    Math.max(from.y, to.y),
  ];
  return box[2] - box[0] >= 0.02 && box[3] - box[1] >= 0.02 ? box : undefined;
}

/** Visits that have a usable photo but no model yet, oldest first as given. */
export function visitsNeedingModel<
  T extends { id: string; imageQualityStatus?: string; imageAssets: ReadonlyArray<{ type: string }> },
>(observations: T[], items: Reconstruction[]): T[] {
  return observations.filter(
    (visit) =>
      visit.imageQualityStatus !== "UNUSABLE" &&
      visit.imageAssets.some((asset) => asset.type === "ORIGINAL") &&
      !items.some((item) => item.observationId === visit.id),
  );
}

/** Area changes smaller than this are within what outlining and camera angle can cause. */
export const AREA_CHANGE_THRESHOLD = 10;

const finitePositive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const finiteNonNegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export interface PhysicalReading {
  lengthMm: number;
  widthMm: number;
  areaCm2: number;
}

/**
 * What one assessment may show a patient. Only a server-validated physical
 * measurement counts; pixel values never qualify, whatever the reliability says.
 */
export type Calibration =
  | { state: "unavailable" }
  | { state: "valid" | "low"; reading: PhysicalReading; pxPerMm: number | null };

export function calibrationOf(item: Reconstruction): Calibration {
  const physical = item.measurements?.physical;
  if (
    !physical ||
    !finiteNonNegative(physical.areaCm2) ||
    !finiteNonNegative(physical.lengthMm) ||
    !finiteNonNegative(physical.widthMm) ||
    item.measurements?.reliability === "PIXEL_ONLY"
  ) {
    return { state: "unavailable" };
  }
  const pxPerMm = item.calibration?.pxPerMm;
  return {
    state: item.measurements?.reliability === "ESTIMATE" ? "valid" : "low",
    reading: physical,
    pxPerMm: finitePositive(pxPerMm) ? pxPerMm : null,
  };
}

const number = (value: number, digits: number) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: digits });

/** Millimetres as the unit a person would read off a ruler. */
export function lengthText(mm: number): string {
  return mm < 10 ? `${number(mm, 1)} mm` : `${number(mm / 10, 1)} cm`;
}

export const areaText = (cm2: number) => `${number(cm2, cm2 < 1 ? 2 : 1)} cm²`;

export const percentText = (value: number) => `${number(Math.abs(value), 1)}%`;

/** Whole days between two ISO dates, never negative. */
export function daysBetween(from: string, to: string): number {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
}

export function elapsedText(days: number): string {
  if (days < 1) return "Trong cùng ngày";
  if (days < 14) return `${days} ngày`;
  if (days < 60) return `${Math.round(days / 7)} tuần`;
  if (days < 730) return `${Math.round(days / 30)} tháng`;
  return `${Math.round(days / 365)} năm`;
}

/** Below this the observed lesion is tiny; it is not a statement about healing. */
export const NEAR_ZERO_CM2 = 0.1;
/** Reductions from here up read as clearly shrinking rather than slightly. */
export const STRONG_REDUCTION = 30;

export type Trend = "empty" | "nearZero" | "shrinking" | "slightlySmaller" | "stable" | "larger";

export const TREND_TITLE: Record<Trend, string> = {
  empty: "Không phát hiện vùng tổn thương trong ảnh hiện tại",
  nearZero: "Diện tích tổn thương quan sát được còn rất nhỏ",
  shrinking: "Diện tích tổn thương đang thu nhỏ",
  slightlySmaller: "Diện tích có xu hướng giảm",
  stable: "Diện tích chưa thay đổi rõ",
  larger: "Diện tích tổn thương tăng so với lần trước",
};

/** Percent the area shrank relative to the initial one; null unless both are real and initial > 0. */
export function reductionOf(before: number | null | undefined, after: number | null | undefined): number | null {
  if (!finiteNonNegative(before) || !finiteNonNegative(after) || before <= 0) return null;
  return Math.round(((before - after) / before) * 1000) / 10;
}

/** Classifies a valid pair of areas. Order matters: an empty mask is never "recovery". */
export function classifyTrend(before: number, after: number): Trend | null {
  const reduction = reductionOf(before, after);
  if (reduction === null) return null;
  if (after === 0) return "empty";
  if (after < NEAR_ZERO_CM2 && reduction > 0) return "nearZero";
  if (reduction >= STRONG_REDUCTION) return "shrinking";
  if (reduction >= AREA_CHANGE_THRESHOLD) return "slightlySmaller";
  if (reduction <= -AREA_CHANGE_THRESHOLD) return "larger";
  return "stable";
}

export type ComparisonStatus =
  | { kind: "measured"; trend: Trend; percent: number; before: number; after: number; difference: number; low: boolean; headline: string }
  | { kind: "unavailable"; reason: "none" | "one" | "failed"; headline: string; hint: string };

export const CAPTURE_HINT =
  "Đặt thẻ đo DermaHealth (ArUco 20 mm) sát tổn thương, nằm trọn trong ảnh, không bị che, loá hay mờ, và chụp vuông góc với mặt da.";

/**
 * The only place a physical comparison is decided. Both visits need their own
 * valid calibration and the server must have produced an area change; the
 * wording stays neutral and never says the lesion has healed or worsened.
 */
export function comparisonStatus(
  previous: Reconstruction,
  current: Reconstruction,
  measurements: ReconstructionComparison["measurements"] | undefined,
): ComparisonStatus {
  const [a, b] = [calibrationOf(previous), calibrationOf(current)];
  if (a.state === "unavailable" || b.state === "unavailable") {
    const both = a.state === "unavailable" && b.state === "unavailable";
    return {
      kind: "unavailable",
      reason: both ? "none" : "one",
      headline: both
        ? "Chưa đủ dữ liệu đo thực tế để so sánh diện tích. Hãy chụp lại ảnh có thẻ chuẩn tỷ lệ."
        : "Chưa đủ dữ liệu đo thực tế để so sánh diện tích: chỉ một trong hai ảnh có thẻ chuẩn tỷ lệ hợp lệ. Hãy chụp lại ảnh có thẻ chuẩn tỷ lệ.",
      hint: CAPTURE_HINT,
    };
  }
  const area = measurements?.changes.find((change) => change.key === "areaCm2");
  if (!measurements || !area || area.previous === null || area.current === null || area.reductionPercent === null) {
    return {
      kind: "unavailable",
      reason: "failed",
      headline: area?.missingReason ?? "Chưa tính được thay đổi diện tích giữa hai lần đánh giá.",
      hint: "Hãy thử chọn lại hai lần khám hoặc chụp lại ảnh theo hướng dẫn.",
    };
  }
  const trend = classifyTrend(area.previous, area.current);
  const percent = reductionOf(area.previous, area.current);
  if (!trend || percent === null) {
    return {
      kind: "unavailable",
      reason: "failed",
      headline: "Diện tích ban đầu bằng 0 hoặc thiếu nên không tính được phần trăm thay đổi.",
      hint: "Hãy chụp lại ảnh có thẻ chuẩn tỷ lệ.",
    };
  }
  return {
    kind: "measured",
    trend,
    percent,
    before: area.previous,
    after: area.current,
    difference: Math.round((area.current - area.previous) * 100) / 100,
    low: measurements.lowConfidence || a.state === "low" || b.state === "low" || trend === "empty",
    headline: TREND_TITLE[trend],
  };
}

export interface TrendPoint {
  id: string;
  capturedAt: string;
  /** Null when this visit has no valid physical area; it is never drawn as zero. */
  areaCm2: number | null;
}

/** Physical areas per visit, oldest first. Visits measured by another algorithm version count as missing. */
export function areaSeries(visits: Reconstruction[]): TrendPoint[] {
  const version = visits[visits.length - 1]?.measurements?.version;
  return visits.map((visit) => {
    const calibration = calibrationOf(visit);
    const sameVersion = visit.measurements?.version === version;
    return {
      id: visit.id,
      capturedAt: visit.capturedAt,
      areaCm2: calibration.state !== "unavailable" && sameVersion ? calibration.reading.areaCm2 : null,
    };
  });
}

/** Millimetres of the photo's long side, from the card scale. Null when uncalibrated. */
export const photoExtentMm = (width: number, height: number, pxPerMm: number | null) =>
  pxPerMm ? Math.max(width, height) / pxPerMm : null;
