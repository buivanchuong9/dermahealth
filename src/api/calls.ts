// Calls started from a chat. The server decides who may ring whom and who may join.
import { BUILD_PORTAL } from "../security/buildPortal";
import type { MeetingAccess, Participant, ParticipantRole } from "../features/meeting/logic";
import { http } from "./http";

const base = BUILD_PORTAL === "admin" ? "/api/v1/calls/staff" : "/api/v1/calls/my";
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

export interface ChatCallState {
  enabled: boolean;
  canStart: boolean;
  /** Why this person cannot start one; null when they can. */
  reason: string | null;
  callId: string | null;
  /** The appointment call already open for this patient; the chat does not ring a second one. */
  visitAppointmentId?: string | null;
}

export interface IncomingCall {
  callId: string;
  callerName: string;
  groupName: string | null;
}

export interface ChatCallContext {
  id: string;
  kind: "conversation" | "group";
  title: string;
  role: ParticipantRole;
  ended: boolean;
  endReason: string | null;
  consentRequired: boolean;
  patientId: string | null;
  participants: Participant[];
  maxParticipants: number;
}

export type ChatCallOrigin = { kind: "conversation" | "group"; id: string };
const origin = ({ kind, id }: ChatCallOrigin) => `${base}/${kind}s/${encodeURIComponent(id)}`;

export const getChatCallState = (from: ChatCallOrigin) => http.get<ChatCallState>(origin(from));
/** Admin portal only: patients answer calls, they do not place them. */
export const startChatCall = (from: ChatCallOrigin) => http.post<{ callId: string }>(origin(from));
export const getIncomingCalls = () =>
  http.get<{ enabled: boolean; calls: IncomingCall[] }>(`${base}/incoming`);
export const getChatCall = (callId: string) => http.get<ChatCallContext>(one(callId));
export const answerChatCall = (callId: string) => http.post(`${one(callId)}/answer`);
export const declineChatCall = (callId: string) => http.post(`${one(callId)}/decline`);
export const getChatCallAccess = (callId: string) => http.post<MeetingAccess>(`${one(callId)}/access-tokens`);
export const leaveChatCall = (callId: string) => http.post(`${one(callId)}/leave`);
export const endChatCall = (callId: string) => http.post(`${one(callId)}/end`);
