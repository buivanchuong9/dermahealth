import type { LabResultFlag, LabTestStatus } from "../../api/lab";

export const STATUS_META: Record<LabTestStatus, { label: string; color: string }> = {
  awaiting_sample: { label: "Chờ lấy mẫu", color: "purple" },
  awaiting_result: { label: "Chờ kết quả", color: "processing" },
  resulted: { label: "Đã trả kết quả", color: "green" },
  rejected: { label: "Mẫu hỏng", color: "red" },
};

export const FLAG_META: Record<LabResultFlag, { label: string; color: string }> = {
  normal: { label: "Bình thường", color: "green" },
  low: { label: "Thấp", color: "gold" },
  high: { label: "Cao", color: "orange" },
  critical: { label: "Nguy hiểm", color: "red" },
  positive: { label: "Dương tính", color: "volcano" },
  negative: { label: "Âm tính", color: "green" },
};
