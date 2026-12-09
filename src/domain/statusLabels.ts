// Status codes come from the server in English; a person must only ever read Vietnamese.
// A code nobody has described yet gets no label (null), never the raw code.

export interface StatusMeta {
  label: string;
  color: string;
}

const META: Record<string, StatusMeta> = {
  // Appointments
  upcoming: { label: "Sắp tới", color: "blue" },
  done: { label: "Đã khám", color: "green" },
  cancelled: { label: "Đã hủy", color: "default" },
  missed: { label: "Vắng mặt", color: "orange" },
  // Orders for tests and procedures
  requested: { label: "Đã chỉ định", color: "blue" },
  in_progress: { label: "Đang thực hiện", color: "processing" },
  invalid_sample: { label: "Cần lấy lại mẫu", color: "orange" },
  result_ready: { label: "Đã có kết quả", color: "green" },
  completed: { label: "Đã hoàn thành", color: "green" },
  // Diagnoses and medical records
  none: { label: "Chưa có", color: "default" },
  provisional: { label: "Tạm thời", color: "gold" },
  differential: { label: "Chẩn đoán phân biệt", color: "gold" },
  confirmed: { label: "Đã xác nhận", color: "green" },
  revised: { label: "Đã chỉnh sửa", color: "blue" },
  draft: { label: "Bản nháp", color: "default" },
  in_review: { label: "Đang xem xét", color: "processing" },
  awaiting_signature: { label: "Chờ ký", color: "warning" },
  signed: { label: "Đã ký", color: "green" },
  amended: { label: "Đã bổ sung", color: "blue" },
  record_signed: { label: "Đã ký hồ sơ", color: "green" },
  // Review and general
  pending: { label: "Đang chờ", color: "default" },
  accepted: { label: "Đã chấp nhận", color: "green" },
  partial: { label: "Chấp nhận một phần", color: "gold" },
  rejected: { label: "Đã từ chối", color: "red" },
  active: { label: "Đang hiệu lực", color: "green" },
  inactive: { label: "Không còn hiệu lực", color: "default" },
  resolved: { label: "Đã khỏi", color: "green" },
  ended: { label: "Đã kết thúc", color: "default" },
};

/** Looks the code up ignoring case and `-`/space; null when it is not described. */
export function statusMeta(code: string | null | undefined): StatusMeta | null {
  if (!code) return null;
  const key = code.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return META[key] ?? null;
}

export const statusLabel = (code: string | null | undefined): string | null => statusMeta(code)?.label ?? null;
