import type { LabOrderStatus } from "../../api/labWork";

export const STATUS_META: Record<LabOrderStatus, { label: string; color: string }> = {
  pending: { label: "Chờ tiếp nhận", color: "purple" },
  received: { label: "Đã tiếp nhận", color: "blue" },
  processing: { label: "Đang xử lý", color: "processing" },
  completed: { label: "Đã trả kết quả", color: "green" },
};
