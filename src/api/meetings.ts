// Video calls of an appointment. The server decides who may do what; the build only picks the path.
import { BUILD_PORTAL } from "../security/buildPortal";
import type { MeetingAccess, MeetingContext, MeetingSummary, Participant } from "../features/meeting/logic";
import { http } from "./http";

const base = BUILD_PORTAL === "admin" ? "/api/v1/meetings/staff" : "/api/v1/meetings/my";

export const getMeetingContext = (appointmentId: string) =>
  http.get<MeetingContext>(`${base}/appointments/${encodeURIComponent(appointmentId)}`);

/** Admin portal only; there is no patient route for it. */
export const startMeeting = (appointmentId: string) =>
  http.post<MeetingSummary>(`${base}/appointments/${encodeURIComponent(appointmentId)}`);

/** A new short-lived credential for every connection. Keep it in memory only. */
export const getMeetingAccess = (meetingId: string) =>
  http.post<MeetingAccess>(`${base}/${encodeURIComponent(meetingId)}/access-tokens`);

/** Lets this connection publish and subscribe; the server re-checks the seat first. */
export const admitMeeting = (meetingId: string) =>
  http.post<{ admitted: boolean }>(`${base}/${encodeURIComponent(meetingId)}/admit`);

export const leaveMeeting = (meetingId: string) =>
  http.post<MeetingSummary>(`${base}/${encodeURIComponent(meetingId)}/leave`);

export const endMeeting = (meetingId: string) =>
  http.post<MeetingSummary>(`${base}/${encodeURIComponent(meetingId)}/end`);

// Admin portal only, like startMeeting.
export interface Candidate {
  userId: string;
  displayName: string;
  staffRole: "doctor" | "nurse" | null;
}

export interface Invitation {
  meetingId: string;
  appointmentId: string;
  patientName: string;
  hostName: string;
  startedAt: string;
}

export const getInvitations = () => http.get<Invitation[]>(`${base}/invitations`);

export const getCandidates = (meetingId: string) =>
  http.get<Candidate[]>(`${base}/${encodeURIComponent(meetingId)}/candidates`);

export const inviteParticipant = (meetingId: string, userId: string) =>
  http.post<Participant>(`${base}/${encodeURIComponent(meetingId)}/participants`, { userId });

export const removeParticipant = (meetingId: string, participantId: string) =>
  http.delete<Participant[]>(
    `${base}/${encodeURIComponent(meetingId)}/participants/${encodeURIComponent(participantId)}`,
  );
