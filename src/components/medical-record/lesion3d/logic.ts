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

export interface Verdict {
  type: "success" | "warning" | "info";
  title: string;
  description: string;
}

/** Better or worse, judged only from the area in physical units. */
export function progressVerdict(measurements: ReconstructionComparison["measurements"]): Verdict {
  const area = measurements.changes.find((change) => change.key === "areaCm2");
  const reduction = area?.reductionPercent ?? null;
  if (!area || reduction === null) {
    return {
      type: "info",
      title: "Chưa đủ cơ sở để kết luận tốt lên hay xấu đi",
      description: `${area?.missingReason ?? "Không có số đo diện tích."} Khi không có thẻ đo, tổn thương to hay nhỏ trong ảnh còn tùy khoảng cách chụp.`,
    };
  }
  const values = `Diện tích ${area.previous} ${area.unit} → ${area.current} ${area.unit}.`;
  const caution = measurements.lowConfidence ? " Độ tin cậy thấp, nên chụp lại để kiểm tra." : "";
  if (reduction >= AREA_CHANGE_THRESHOLD) {
    return {
      type: "success",
      title: `Có xu hướng tốt lên: diện tích giảm ${reduction}%`,
      description: `${values} Thu nhỏ chưa có nghĩa là đã khỏi, hãy tiếp tục theo chỉ định của bác sĩ.${caution}`,
    };
  }
  if (reduction <= -AREA_CHANGE_THRESHOLD) {
    return {
      type: "warning",
      title: `Có xu hướng xấu đi: diện tích tăng ${-reduction}%`,
      description: `${values} Bạn nên liên hệ bác sĩ để được đánh giá.${caution}`,
    };
  }
  return {
    type: "info",
    title: "Kích thước chưa thay đổi rõ",
    description: `${values} Chênh lệch dưới ${AREA_CHANGE_THRESHOLD}% có thể do cách chụp.${caution}`,
  };
}
