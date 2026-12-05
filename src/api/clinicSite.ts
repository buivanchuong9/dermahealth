// Phòng khám chỉ có một cơ sở. Mọi nơi cần clinicLocationId đều lấy ở đây,
// để bác sĩ, bệnh nhân và lễ tân luôn dùng cùng một mã.
import { http } from "./http";

let pending: Promise<string> | undefined;

const discover = async () => {
  const rows = await http.get<
    Array<{ clinicAssignments: Array<{ clinicLocationId: string }> }>
  >("/api/v1/practitioners");
  // Sắp xếp để kết quả không phụ thuộc thứ tự máy chủ trả về.
  const [id] = rows
    .flatMap((row) => row.clinicAssignments.map((item) => item.clinicLocationId))
    .sort();
  if (!id) throw new Error("Phòng khám chưa được cấu hình. Vui lòng liên hệ quản trị viên.");
  return id;
};

/** Ưu tiên VITE_CLINIC_LOCATION_ID; chưa khai thì lấy từ phân công của bác sĩ. */
export function getClinicId(): Promise<string> {
  const configured = import.meta.env.VITE_CLINIC_LOCATION_ID;
  if (configured) return Promise.resolve(configured);
  pending ??= discover().catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
