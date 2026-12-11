// Đọc để điền phiếu kết luận. Chữ nhận dạng và gợi ý không được lưu ở máy chủ.
import type { Suggestion } from "../features/dictation/logic";
import { http } from "./http";

export interface Dictation {
  transcript: string;
  /** Null: nghe được nhưng chưa tách được thành các ô. */
  suggestion: Suggestion | null;
}

export const getDictationStatus = (signal?: AbortSignal) =>
  http.get<{ enabled: boolean }>("/api/v1/dictation", { signal });

export function dictate(appointmentId: string, wav: Blob, signal?: AbortSignal) {
  const form = new FormData();
  form.append("file", wav, "dictation.wav");
  return http.post<Dictation>(`/api/v1/visits/${appointmentId}/dictation`, form, { signal });
}
