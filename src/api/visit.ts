// Tiến trình khám bệnh. Hợp đồng đầy đủ: docs/tien-trinh-kham-api.md
// Máy chủ quyết định trạng thái và các thao tác được phép; giao diện không tự suy luận.
import { getClinicId } from "./clinicSite";
import { fetchBlob, http, openStream } from "./http";
import type { PharmacyCounter, ProductOrder, ProductSuggestion, SuggestionInput } from "./pharmacy";

export type VisitStatus =
  | "confirmed"
  | "cancelled"
  | "no_show"
  | "waiting"
  | "in_exam"
  | "awaiting_sample"
  | "awaiting_results"
  | "results_ready"
  | "awaiting_signature"
  | "closed";

export type VisitAction =
  | "cancel"
  | "check_in"
  | "mark_no_show"
  | "call"
  | "save_preliminary"
  | "request_tests"
  | "collect_sample"
  | "reject_sample"
  | "record_results"
  | "submit_conclusion"
  | "return_to_exam"
  | "sign_electronic"
  | "confirm_paper_signature"
  | "add_addendum";

export interface VisitMedication {
  name: string;
  dose: string;
  frequency: string;
  durationDays: number;
  instructions?: string;
}

export interface VisitTest {
  id: string;
  name: string;
  sampleCode?: string | null;
  result?: string | null;
  rejectedReason?: string | null;
  /** Do phòng xét nghiệm nhập (docs/xet-nghiem-api.md); máy chủ cũ không gửi. */
  unit?: string | null;
  referenceRange?: string | null;
  flag?: "normal" | "low" | "high" | "critical" | "positive" | "negative" | null;
  resultNote?: string | null;
  resultedAt?: string | null;
  resultedBy?: string | null;
}

export interface VisitAttachment {
  id: string;
  kind: "photo" | "signed_scan" | "lab_result";
  fileName: string;
  /** Đường dẫn cùng origin, tải kèm token. */
  url: string;
  uploadedAt: string;
}

export interface VisitSummary {
  appointmentId: string;
  encounterId: string | null;
  status: VisitStatus;
  patientName: string;
  doctorName: string;
  roomName: string | null;
  startAt: string;
  /** Vị trí trong hàng đợi của phòng, 1 là người kế tiếp. */
  queuePosition: number | null;
  lateMinutes: number | null;
  version: number;
}

/** Thông tin bệnh nhân máy chủ chép sẵn vào phiếu khi tạo. */
export interface VisitPatient {
  code: string;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  gender: "male" | "female" | "other" | null;
  phone: string | null;
  address: string | null;
  nationalId: string | null;
  insuranceNumber: string | null;
  insuranceValidUntil: string | null;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
}

export interface VisitDetail extends VisitSummary {
  /** Nội dung mã QR của phiếu; null khi lịch đã hủy hoặc vắng mặt. */
  qrCode: string | null;
  patient: VisitPatient;
  /** Lý do khám bệnh nhân khai lúc đặt lịch. */
  visitReason: string | null;
  allowedActions: VisitAction[];
  reason: string | null;
  preliminaryNote: string | null;
  tests: VisitTest[];
  diagnosis: string | null;
  advice: string | null;
  medications: VisitMedication[];
  attachments: VisitAttachment[];
  signature: {
    method: "electronic" | "paper";
    signedBy: string;
    signedAt: string;
  } | null;
  addenda: Array<{ text: string; by: string; at: string }>;
  history: Array<{ status: VisitStatus; by: string; at: string; note?: string | null }>;
  /** Nhà thuốc (docs/nha-thuoc-api.md); máy chủ cũ không gửi. */
  productSuggestions?: ProductSuggestion[];
  productOrders?: ProductOrder[];
  pharmacyCounter?: PharmacyCounter | null;
  canOrderProducts?: boolean;
}

export interface VisitActionPayload {
  reason?: string;
  note?: string;
  tests?: string[];
  results?: Array<{ testId: string; result: string }>;
  testId?: string;
  diagnosis?: string;
  advice?: string;
  medications?: VisitMedication[];
  suggestedProducts?: SuggestionInput[];
}

export interface ClinicRoom {
  id: string;
  name: string;
  active: boolean;
}

export type ShiftCode = "morning" | "afternoon" | "evening";

export interface RoomShift {
  id: string;
  roomId: string;
  practitionerId: string;
  practitionerName: string;
  date: string;
  shift: ShiftCode;
}

const visitPath = (appointmentId: string) =>
  `/api/v1/visits/${encodeURIComponent(appointmentId)}`;

// Máy chủ cũ còn trạng thái "chờ mua thuốc" sau khi ký; nay ký xong là xong.
// Bỏ phần này khi máy chủ đã chuyển hết dữ liệu sang `closed`.
const finished = <T extends { status: string }>(item: T): T =>
  item.status === "awaiting_pharmacy" ? { ...item, status: "closed" } : item;

const detail = async (request: Promise<VisitDetail>) => {
  const visit = finished(await request);
  return { ...visit, history: visit.history.map(finished) };
};

export const listVisits = async (params: { date: string; status?: VisitStatus }) =>
  (await http.get<VisitSummary[]>(`/api/v1/visits?${new URLSearchParams(params)}`)).map(finished);

export const getVisit = (appointmentId: string) =>
  detail(http.get<VisitDetail>(visitPath(appointmentId)));

/** Luồng báo phiếu thay đổi (SSE), một kết nối giữ mở. */
export const openVisitEvents = (appointmentId: string, signal: AbortSignal) =>
  openStream(`${visitPath(appointmentId)}/events`, signal);

/** Đổi nội dung mã QR vừa quét thành phiếu khám. Không tự thay đổi trạng thái. */
export const resolveVisitCode = (code: string) =>
  detail(http.post<VisitDetail>("/api/v1/visit-scans", { code }));

export const runVisitAction = (
  appointmentId: string,
  action: VisitAction,
  version: number,
  payload: VisitActionPayload = {},
) =>
  detail(
    http.post<VisitDetail>(`${visitPath(appointmentId)}/actions`, {
      ...payload,
      action,
      version,
    }),
  );

export const uploadVisitAttachment = (
  appointmentId: string,
  kind: VisitAttachment["kind"],
  file: File,
) => {
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file);
  return detail(http.post<VisitDetail>(`${visitPath(appointmentId)}/attachments`, form));
};

export const downloadVisitAttachment = (url: string) => fetchBlob(url);

export const listClinicRooms = () => http.get<ClinicRoom[]>("/api/v1/clinic-rooms");

export const createClinicRoom = async (payload: { name: string }) =>
  http.post<ClinicRoom>("/api/v1/clinic-rooms", {
    ...payload,
    clinicLocationId: await getClinicId(),
  });

export const updateClinicRoom = (
  roomId: string,
  payload: { name?: string; active?: boolean },
) => http.patch<ClinicRoom>(`/api/v1/clinic-rooms/${encodeURIComponent(roomId)}`, payload);

export const listRoomShifts = (date: string) =>
  http.get<RoomShift[]>(`/api/v1/room-shifts?${new URLSearchParams({ date })}`);

export const createRoomShift = (payload: {
  roomId: string;
  practitionerId: string;
  date: string;
  shift: ShiftCode;
}) => http.post<RoomShift>("/api/v1/room-shifts", payload);

export const deleteRoomShift = (shiftId: string) =>
  http.delete<void>(`/api/v1/room-shifts/${encodeURIComponent(shiftId)}`);
