import { http } from './http';

const BASE = '/api/v1/ai/self-skin-analyses';

export type TriageLevel = 'emergency' | 'urgent' | 'soon' | 'routine';

export interface SelfSkinSummary {
  caseId: string;
  status: string;
  bodyRegion: string;
  generatedAt: string;
  triage: { level: TriageLevel; reasons: string[] };
  notADiagnosis: boolean;
}

interface Picture {
  dataUrl: string;
}

export interface SelfSkinResult extends SelfSkinSummary {
  images: Array<{ role: string; original: Picture | null; heatmap: Picture | null }>;
  aggregate: {
    predictions: Array<{ classIndex: number; label?: string; probability: number }>;
    abstained: boolean;
  };
  disclaimer: string;
}

export interface SelfSkinInput {
  closeup: File;
  overview?: File;
  alternate?: File;
  bodyRegion: string;
  durationDays?: number;
  symptoms: string[];
  note?: string;
}

/** The owner is the signed-in account: no patient or encounter id is ever sent. */
export function analyzeOwnSkin(input: SelfSkinInput, idempotencyKey: string) {
  const form = new FormData();
  form.append('closeup', input.closeup);
  if (input.overview) form.append('overview', input.overview);
  if (input.alternate) form.append('alternate', input.alternate);
  form.append('bodyRegion', input.bodyRegion);
  if (input.durationDays !== undefined) form.append('durationDays', String(input.durationDays));
  if (input.symptoms.length) form.append('symptoms', JSON.stringify(input.symptoms));
  if (input.note?.trim()) form.append('note', input.note.trim());
  return http.post<SelfSkinResult>(BASE, form, { idempotencyKey });
}

export const listOwnAnalyses = () => http.get<SelfSkinSummary[]>(BASE);

export const getOwnAnalysis = (caseId: string) =>
  http.get<SelfSkinResult>(`${BASE}/${encodeURIComponent(caseId)}`);
