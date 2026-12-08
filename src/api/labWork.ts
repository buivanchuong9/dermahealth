// Phòng xét nghiệm. Hợp đồng đầy đủ: docs/xet-nghiem-api.md
// Bác sĩ chỉ định xét nghiệm thì máy chủ lưu một phiếu xét nghiệm (kèm trạng thái) vào cơ sở dữ liệu;
// phòng xét nghiệm đọc danh sách phiếu đó. Máy chủ quyết định trạng thái và thao tác được phép.
import { fetchBlob, http } from "./http";

export type LabOrderStatus = "pending" | "received" | "processing" | "completed";
export type LabOrderAction = "receive" | "start_processing" | "return_results";

export interface LabOrderTest {
  id: string;
  name: string;
  /** Có sau khi trả kết quả. */
  result: string | null;
}

/** Một phiếu xét nghiệm do bác sĩ chuyển sang phòng xét nghiệm. */
export interface LabOrder {
  id: string;
  appointmentId: string;
  status: LabOrderStatus;
  patientName: string;
  patientCode: string;
  dateOfBirth: string | null;
  gender: "male" | "female" | "other" | null;
  doctorName: string;
  visitReason: string | null;
  /** Ghi chú của bác sĩ cho phòng xét nghiệm. */
  note: string | null;
  tests: LabOrderTest[];
  orderedAt: string;
  receivedAt: string | null;
  receivedBy: string | null;
  processingAt: string | null;
  processingBy: string | null;
  completedAt: string | null;
  completedBy: string | null;
  attachments: Array<{ id: string; fileName: string; url: string }>;
  allowedActions: LabOrderAction[];
  /** Gửi lại khi thao tác; cũ thì máy chủ trả 409. */
  version: number;
}

const orderPath = (id: string) => `/api/v1/lab/orders/${encodeURIComponent(id)}`;

/** Phiếu đang mở (mọi ngày) và phiếu đã trả kết quả của ngày `date`. */
export const listLabOrders = (date: string) =>
  http.get<LabOrder[]>(`/api/v1/lab/orders?${new URLSearchParams({ date })}`);

/** Đổi mã QR của phiếu khám vừa quét thành phiếu xét nghiệm đang mở của lượt khám đó. Không đổi trạng thái. */
export const scanLabOrder = (code: string) => http.post<LabOrder>("/api/v1/lab/order-scans", { code });

export const receiveLabOrder = (order: LabOrder) =>
  http.post<LabOrder>(`${orderPath(order.id)}/actions`, { action: "receive", version: order.version });

export const startLabProcessing = (order: LabOrder) =>
  http.post<LabOrder>(`${orderPath(order.id)}/actions`, { action: "start_processing", version: order.version });

/** Tải phiếu kết quả (ảnh, PDF) lên trước khi trả kết quả. Trả phiếu đã cập nhật. */
export const uploadLabOrderFile = (order: LabOrder, file: File) => {
  const form = new FormData();
  form.set("file", file);
  return http.post<LabOrder>(`${orderPath(order.id)}/attachments`, form);
};

export const returnLabResults = (order: LabOrder, results: Array<{ testId: string; result: string }>) =>
  http.post<LabOrder>(`${orderPath(order.id)}/actions`, {
    action: "return_results",
    version: order.version,
    results,
  });

/** Tải một tệp đính kèm của phiếu (`url` trong `attachments`, cùng origin, kèm token). */
export const downloadLabAttachment = (url: string) => fetchBlob(url);
