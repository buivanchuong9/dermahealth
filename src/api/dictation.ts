// Ghi âm thành chữ. Âm thanh và chữ nhận dạng không được lưu ở máy chủ.
import { http } from "./http";

export const getDictationStatus = (signal?: AbortSignal) =>
  http.get<{ enabled: boolean }>("/api/v1/dictation", { signal });

export function dictate(appointmentId: string, wav: Blob, signal?: AbortSignal) {
  const form = new FormData();
  form.append("file", wav, "dictation.wav");
  return http.post<{ transcript: string }>(`/api/v1/visits/${appointmentId}/dictation`, form, { signal });
}
