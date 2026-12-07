import { fetchBlob, http } from "./http";
import type {
  CameraView,
  Reconstruction,
  ReconstructionComparison,
  SegmentationBox, SegmentationPoint,
} from "../components/medical-record/lesion3d/logic";

export interface SegmentationProposal {
  maskPngBase64: string;
  maskWidth: number;
  maskHeight: number;
  lesionFraction: number;
  method: string;
  model: string | null;
  score: number | null;
  warnings: string[];
  quality: { usable: boolean; blocking: string[]; warnings: string[] };
  calibration: { method: "NONE" | "ARUCO_MARKER" };
}

const id = encodeURIComponent;

export const segmentLesionPhoto = (
  observationId: string,
  sourceAssetId: string,
  points: SegmentationPoint[],
  signal?: AbortSignal,
  box?: SegmentationBox,
) =>
  http.post<SegmentationProposal>(
    `/api/v1/observations/${id(observationId)}/segmentations`,
    { sourceAssetId, ...(points.length ? { points } : {}), ...(box ? { box } : {}) },
    { signal },
  );

export function createReconstruction(
  observationId: string,
  input: { sourceAssetId: string; segmentationMethod: string; maskEdited: boolean; mask: Blob },
) {
  const form = new FormData();
  form.append("sourceAssetId", input.sourceAssetId);
  form.append("segmentationMethod", input.segmentationMethod);
  form.append("maskEdited", String(input.maskEdited));
  form.append("mask", input.mask, "mask.png");
  return http.post<Reconstruction>(
    `/api/v1/observations/${id(observationId)}/reconstructions`,
    form,
  );
}

export const listReconstructions = (lesionId: string, signal?: AbortSignal) =>
  http
    .get<{ items: Reconstruction[] }>(`/api/v1/lesions/${id(lesionId)}/reconstructions`, { signal })
    .then((result) => result.items);

export const compareReconstructions = (
  lesionId: string,
  previousId: string,
  currentId: string,
  signal?: AbortSignal,
) =>
  http.get<ReconstructionComparison>(
    `/api/v1/lesions/${id(lesionId)}/reconstruction-comparison?previousId=${id(previousId)}&currentId=${id(currentId)}`,
    { signal },
  );

/** Files are streamed by the API after an access check, never from a public URL. */
export const fetchReconstructionFile = (
  reconstructionId: string,
  kind: "model" | "mask" | "photo",
  signal?: AbortSignal,
) => fetchBlob(`/api/v1/reconstructions/${id(reconstructionId)}/files/${kind}`, signal);

export const retryReconstruction = (reconstructionId: string) =>
  http.post<Reconstruction>(`/api/v1/reconstructions/${id(reconstructionId)}/retry`);

export const saveViewState = (reconstructionId: string, view: CameraView) =>
  http.put<Reconstruction>(`/api/v1/reconstructions/${id(reconstructionId)}/view-state`, view);
