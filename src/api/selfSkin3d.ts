import { http } from './http';
import type { SegmentationProposal } from './lesionReconstruction';
import type { SegmentationBox, SegmentationPoint } from '../components/medical-record/lesion3d/logic';

const BASE = '/api/v1/ai/self-skin-3d';

export interface SelfSkin3dModel {
  glbBase64: string;
  maskPngBase64: string;
  metadata: { geometrySource?: string };
  measurements: {
    physical: { lengthMm: number; widthMm: number; areaCm2: number } | null;
    warnings: string[];
  };
}

/** The photo is sent for processing only: the server stores nothing. */
export function segmentOwnPhoto(
  photo: File,
  points: SegmentationPoint[],
  signal?: AbortSignal,
  box?: SegmentationBox,
) {
  const form = new FormData();
  form.append('photo', photo);
  if (points.length) form.append('points', JSON.stringify(points));
  if (box) form.append('box', JSON.stringify(box));
  return http.post<SegmentationProposal>(`${BASE}/segmentations`, form, { signal });
}

export function buildOwnModel(photo: File, mask: Blob, signal?: AbortSignal) {
  const form = new FormData();
  form.append('photo', photo);
  form.append('mask', mask, 'mask.png');
  return http.post<SelfSkin3dModel>(`${BASE}/models`, form, { signal });
}
