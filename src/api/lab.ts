// Phòng xét nghiệm. Hợp đồng đầy đủ: docs/xet-nghiem-api.md
// Máy chủ quyết định trạng thái và thao tác được phép của từng mẫu; giao diện không tự suy luận.
import { http } from "./http";

/** Trạng thái của một xét nghiệm (một dòng chỉ định), không phải của cả lượt khám. */
export type LabTestStatus =
  | "awaiting_sample" // bác sĩ đã chỉ định, chờ lấy mẫu
  | "awaiting_result" // đã lấy mẫu, chờ nhập kết quả
  | "resulted" // đã có kết quả, đã gửi bác sĩ
  | "rejected"; // mẫu hỏng, chờ lấy lại

export type LabResultFlag = "normal" | "low" | "high" | "critical" | "positive" | "negative";

export type LabAction = "collect" | "reject" | "record_result" | "amend_result";

export interface LabTest {
  id: string;
  appointmentId: string;
  /** Tên xét nghiệm bác sĩ chỉ định, ví dụ "Soi nấm". */
  name: string;
  status: LabTestStatus;
  /** Có từ lúc lấy mẫu; dán lên ống mẫu. */
  sampleCode: string | null;
  patientName: string;
  patientCode: string;
  dateOfBirth: string | null;
  gender: "male" | "female" | "other" | null;
  doctorName: string;
  /** Ghi chú của bác sĩ cho phòng xét nghiệm. */
  orderNote: string | null;
  /** Chỉ định khẩn: xếp lên đầu. */
  urgent: boolean;
  orderedAt: string;
  collectedAt: string | null;
  collectedBy: string | null;
  resultedAt: string | null;
  resultedBy: string | null;
  rejectedReason: string | null;
  result: LabResultValue | null;
  allowedActions: LabAction[];
  /** Tăng mỗi lần đổi; gửi lại khi thao tác để tránh ghi đè. */
  version: number;
}

export interface LabResultValue {
  /** Giá trị hoặc kết luận, ví dụ "5.2" hoặc "Dương tính". */
  value: string;
  unit: string | null;
  referenceRange: string | null;
  flag: LabResultFlag | null;
  note: string | null;
  attachments: Array<{ id: string; fileName: string; url: string }>;
}

export interface LabSummary {
  awaitingSample: number;
  awaitingResult: number;
  resultedToday: number;
  rejectedToday: number;
  urgent: number;
}

export interface LabResultPayload {
  value: string;
  unit?: string;
  referenceRange?: string;
  flag?: LabResultFlag;
  note?: string;
  /** Id tệp đã tải lên qua `uploadLabAttachment`. */
  attachmentIds?: string[];
}

const testPath = (id: string) => `/api/v1/lab/tests/${encodeURIComponent(id)}`;

export const listLabTests = (params: { status?: LabTestStatus; date?: string; search?: string }) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return http.get<LabTest[]>(`/api/v1/lab/tests?${query}`);
};

export const getLabSummary = (date: string) =>
  http.get<LabSummary>(`/api/v1/lab/summary?${new URLSearchParams({ date })}`);

/** Quét hoặc gõ mã mẫu để mở đúng xét nghiệm. 404 nếu mã không có. */
export const findLabTestBySample = (sampleCode: string) =>
  http.get<LabTest>(`/api/v1/lab/tests/by-sample/${encodeURIComponent(sampleCode)}`);

export const collectLabSample = (id: string, version: number) =>
  http.post<LabTest>(`${testPath(id)}/collect`, { version });

export const rejectLabSample = (id: string, version: number, reason: string) =>
  http.post<LabTest>(`${testPath(id)}/reject`, { version, reason });

export const recordLabResult = (id: string, version: number, payload: LabResultPayload) =>
  http.post<LabTest>(`${testPath(id)}/result`, { ...payload, version });

/** Sửa kết quả đã gửi: bắt buộc `reason`, bản cũ được giữ lại trong lịch sử. */
export const amendLabResult = (id: string, version: number, payload: LabResultPayload & { reason: string }) =>
  http.post<LabTest>(`${testPath(id)}/result/amendments`, { ...payload, version });

/** Tải tệp (phiếu in từ máy xét nghiệm, ảnh) lên trước, rồi gửi `id` trong `attachmentIds`. */
export const uploadLabAttachment = (id: string, file: File) => {
  const form = new FormData();
  form.set("file", file);
  return http.post<{ id: string; fileName: string; url: string }>(`${testPath(id)}/attachments`, form);
};
