import { fetchBlob, http } from "./http";
import type { SegmentationProposal } from "./lesionReconstruction";
import type {
  Measurement,
  MeasurementPreview,
  MeasurementSeries,
} from "../components/medical-record/measurement/logic";
import type { SegmentationBox, SegmentationPoint } from "../components/medical-record/lesion3d/logic";

const id = encodeURIComponent;

export const segmentForMeasurement = (
  observationId: string,
  sourceAssetId: string,
  points: SegmentationPoint[],
  signal?: AbortSignal,
  box?: SegmentationBox,
) =>
  http.post<SegmentationProposal>(
    `/api/v1/observations/${id(observationId)}/measurement-segmentations`,
    { sourceAssetId, ...(points.length ? { points } : {}), ...(box ? { box } : {}) },
    { signal },
  );

export interface AcceptedMask {
  sourceAssetId: string;
  mask: Blob;
  segmentationMethod: string;
  maskEdited: boolean;
}

export function previewMeasurement(observationId: string, input: AcceptedMask) {
  const form = new FormData();
  form.append("sourceAssetId", input.sourceAssetId);
  form.append("mask", input.mask, "mask.png");
  return http.post<MeasurementPreview>(
    `/api/v1/observations/${id(observationId)}/measurement-previews`,
    form,
  );
}

export function saveMeasurement(
  observationId: string,
  input: AcceptedMask & { cardSizeConfirmed: boolean },
) {
  const form = new FormData();
  form.append("sourceAssetId", input.sourceAssetId);
  form.append("segmentationMethod", input.segmentationMethod);
  form.append("maskEdited", String(input.maskEdited));
  form.append("cardSizeConfirmed", String(input.cardSizeConfirmed));
  form.append("mask", input.mask, "mask.png");
  return http.post<Measurement>(`/api/v1/observations/${id(observationId)}/measurements`, form);
}

export const getMeasurementSeries = (
  lesionId: string,
  baselineObservationId?: string,
  signal?: AbortSignal,
) =>
  http.get<MeasurementSeries>(
    `/api/v1/lesions/${id(lesionId)}/measurements${
      baselineObservationId ? `?baselineObservationId=${id(baselineObservationId)}` : ""
    }`,
    { signal },
  );

export const confirmMeasurement = (measurementId: string) =>
  http.post<Measurement>(`/api/v1/measurements/${id(measurementId)}/confirm`);

export const fetchMeasurementMask = (measurementId: string, signal?: AbortSignal) =>
  fetchBlob(`/api/v1/measurements/${id(measurementId)}/mask`, signal);
