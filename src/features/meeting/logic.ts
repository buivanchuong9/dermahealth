// Pure decisions of the video call screen. No imports, so node --test can run it.

export type MeetingStatus = "in_progress" | "completed" | "cancelled";

export interface MeetingSummary {
  id: string;
  appointmentId: string;
  status: MeetingStatus;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
  endReason:
    | "host_ended"
    | "max_duration"
    | "appointment_changed"
    | "appointment_completed"
    | "access_revoked"
    | "consent_withdrawn"
    | "feature_disabled"
    | null;
}

export type UnavailableReason =
  | "disabled"
  | "not_video"
  | "appointment_not_active"
  | "patient_has_no_account"
  | "too_early"
  | "too_late";

export type ParticipantRole = "host" | "patient" | "clinician";

export interface Participant {
  /** The seat in this call, and the identity on the media server. */
  identity: string;
  role: ParticipantRole;
  displayName: string;
}

export interface MeetingContext {
  appointmentId: string;
  role: ParticipantRole;
  unavailableReason: UnavailableReason | null;
  joinOpensAt: string;
  joinClosesAt: string;
  patientId: string | null;
  consentRequired: boolean;
  /** The patient has not yet agreed that other medical staff may be invited. */
  groupConsentMissing: boolean;
  /** The host may invite others into this call. */
  guestsAllowed: boolean;
  maxParticipants: number;
  participants: Participant[];
  meeting: MeetingSummary | null;
}

export interface MeetingAccess {
  url: string;
  token: string;
  expiresAt: string;
  identity: string;
  participants: Participant[];
}

export type Lobby =
  /** The doctor may open a new call. */
  | { kind: "start" }
  /** A call is open and this person may enter it. */
  | { kind: "join"; meetingId: string }
  /** The patient waits for the doctor. */
  | { kind: "wait" }
  | { kind: "consent" }
  | { kind: "unavailable"; reason: UnavailableReason };

export function lobbyOf(context: MeetingContext, now: number = Date.now()): Lobby {
  const running =
    context.meeting?.status === "in_progress" && Date.parse(context.meeting.expiresAt) > now
      ? context.meeting
      : null;
  const reason = context.unavailableReason;
  // A call that is already open outlives the window in which one may be opened.
  if (reason && !(running && (reason === "too_late" || reason === "too_early"))) {
    return { kind: "unavailable", reason };
  }
  if (context.consentRequired) return { kind: "consent" };
  if (running) return { kind: "join", meetingId: running.id };
  return context.role === "host" ? { kind: "start" } : { kind: "wait" };
}

export const UNAVAILABLE_TEXT: Record<UnavailableReason, string> = {
  disabled: "Tính năng gọi video chưa được bật trên hệ thống này.",
  not_video: "Lịch hẹn này không phải lịch khám trực tuyến.",
  appointment_not_active: "Lịch hẹn không còn ở trạng thái sắp diễn ra.",
  patient_has_no_account: "Người bệnh chưa có tài khoản để tham gia cuộc gọi.",
  too_early: "Phòng gọi mở từ 15 phút trước giờ hẹn.",
  too_late: "Đã quá thời gian có thể gọi cho lịch hẹn này.",
};

export type DeviceKind = "camera" | "microphone";

/** Turns a getUserMedia failure into something the person can act on. */
export function deviceErrorText(device: DeviceKind, error: unknown): string {
  const name = typeof error === "object" && error && "name" in error ? String(error.name) : "";
  const label = device === "camera" ? "camera" : "micrô";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return `Trình duyệt đang chặn ${label}. Hãy cho phép ở biểu tượng cạnh thanh địa chỉ rồi bật lại.`;
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return `Không tìm thấy ${label} trên thiết bị này.`;
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return `Không mở được ${label}. Có thể một ứng dụng khác đang dùng.`;
  }
  return `Không bật được ${label}. Vui lòng thử lại.`;
}

export type CallExit =
  /** The person hung up. */
  | "left"
  /** The doctor or the server closed the call. */
  | "ended"
  /** The same person connected again from another tab or device. */
  | "replaced"
  /** The connection could not be kept; joining again is worth trying. */
  | "lost";

/** `reason` is the name of a livekit-client DisconnectReason. */
export function callExitOf(reason: string | undefined): CallExit {
  if (reason === "CLIENT_INITIATED") return "left";
  if (reason === "ROOM_DELETED" || reason === "PARTICIPANT_REMOVED") return "ended";
  if (reason === "DUPLICATE_IDENTITY") return "replaced";
  return "lost";
}

/** After the room closed under someone: is it the same call, still open to them? */
export function canRejoin(context: MeetingContext, meetingId: string, now: number = Date.now()): boolean {
  const lobby = lobbyOf(context, now);
  return lobby.kind === "join" && lobby.meetingId === meetingId;
}

export const ROLE_TEXT: Record<ParticipantRole, string> = {
  host: "Bác sĩ chủ trì",
  patient: "Người bệnh",
  clinician: "Nhân viên y tế",
};

export const nameOf = (identity: string, ...lists: Participant[][]): string =>
  lists.flat().find((p) => p.identity === identity)?.displayName ?? "Người tham gia";

/** Everyone with a seat, and whether their media connection is up right now. */
export function rosterRows(roster: Participant[], own: string, remotes: string[]) {
  return roster.map((p) => ({
    ...p,
    isSelf: p.identity === own,
    present: p.identity === own || remotes.includes(p.identity),
  }));
}

/** Why the host cannot invite another person; null when they can. */
export function inviteBlock(
  context: Pick<MeetingContext, "guestsAllowed" | "participants" | "maxParticipants">,
): string | null {
  if (context.participants.length >= context.maxParticipants) {
    return `Phòng đã đủ ${context.maxParticipants} người.`;
  }
  if (!context.guestsAllowed) return "Người bệnh chưa đồng ý cho thêm người vào cuộc gọi.";
  return null;
}
