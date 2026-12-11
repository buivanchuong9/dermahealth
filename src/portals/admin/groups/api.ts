import { fetchBlob, http, openStream } from '../../../api/http';
import { hasPref } from './prefs';

export interface GroupSummary { id: string; name: string; direct?: boolean; avatarUrl?: string | null; unreadCount: number; mentioned: boolean; latest?: { seq: number; senderName: string; preview: string } | null }
export interface Invitation { groupId: string; name: string; invitedBy: string | null }
export interface Overview {
  clinics: Array<{ id: string; name: string; code: string }>;
  groups: GroupSummary[];
  invitations: Invitation[];
}
export type GroupRole = 'owner' | 'deputy' | 'member';
export interface Member { id: string; displayName: string; accepted: boolean; me: boolean; avatarUrl: string | null; role: GroupRole }
export interface GroupDetail {
  id: string;
  name: string;
  myRole: GroupRole;
  maxMembers: number;
  maxDeputies: number;
  members: Member[];
  direct: boolean;
  avatarUrl?: string | null;
  banned: Array<{ id: string; displayName: string }>;
}
export interface Candidate { id: string; displayName: string; email: string; avatarUrl: string | null }
export interface GroupMessage {
  id: string;
  seq: number;
  mine: boolean;
  /** Thông báo của hệ thống, ví dụ đổi tên nhóm: hiện giữa khung, không có thao tác. */
  system?: boolean;
  senderId?: string;
  senderName: string;
  body: string;
  mentions: Array<{ id: string; displayName: string }>;
  mentionsMe: boolean;
  file?: { name: string; mime: string; size: number } | null;
  replyTo?: { seq: number; senderName: string; excerpt: string } | null;
  createdAt: string;
}

const base = '/api/v1/staff-groups';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

export const getOverview = () => http.get<Overview>(base);
export const createGroup = (organizationId: string, name: string) =>
  http.post<{ id: string }>(base, { organizationId, name });
export const getGroup = (id: string) => http.get<GroupDetail>(one(id));
/** Theo docs/doi-ten-nhom-chat-api.md. */
export const renameGroup = (id: string, name: string) => http.patch<{ id: string; name: string }>(one(id), { name });
const member = (id: string, userId: string) => `${one(id)}/members/${encodeURIComponent(userId)}`;
export const removeMember = (id: string, userId: string, ban = false) =>
  http.post<unknown>(`${member(id, userId)}/remove`, { ban });
export const unbanMember = (id: string, userId: string) => http.post<unknown>(`${member(id, userId)}/unban`);
export const openDirect = (id: string, userId: string) => http.post<{ id: string }>(`${member(id, userId)}/direct`);
export const setMemberRole = (id: string, userId: string, role: GroupRole) =>
  http.post<unknown>(`${member(id, userId)}/role`, { role });
export const listCandidates = (id: string) => http.get<Candidate[]>(`${one(id)}/candidates`);
export const inviteMember = (id: string, email: string) => http.post<unknown>(`${one(id)}/invitations`, { email });
export const acceptInvitation = (id: string) => http.post<unknown>(`${one(id)}/accept`);
export const leaveGroup = (id: string) => http.post<unknown>(`${one(id)}/leave`);
export const deleteGroup = (id: string) => http.delete<unknown>(one(id));
export const deleteGroupMessage = (id: string, messageId: string) =>
  http.delete<unknown>(`${one(id)}/messages/${encodeURIComponent(messageId)}`);
type GroupPage = { items: GroupMessage[]; hasMore: boolean; pinned?: GroupMessage[]; deletedIds?: string[] };
export const listGroupMessages = (id: string, afterSeq: number, delta = false) =>
  http.get<GroupPage>(`${one(id)}/messages?afterSeq=${afterSeq}${delta ? '&delta=true' : ''}`);
/** The 20 messages before beforeSeq, oldest first. */
export const listOlderGroupMessages = (id: string, beforeSeq: number) =>
  http.get<GroupPage>(`${one(id)}/messages?beforeSeq=${beforeSeq}`);
export const openGroupEvents = (id: string, signal: AbortSignal) => openStream(`${one(id)}/events`, signal);
export const sendGroupMessage = (
  id: string,
  message: { body: string; clientMessageId: string; mentionIds: string[]; replyToId?: string },
) => http.post<GroupMessage>(`${one(id)}/messages`, message);
export const markGroupRead = (id: string, lastReadSeq: number) =>
  http.post<unknown>(`${one(id)}/read`, { lastReadSeq });
export const pinGroupMessage = (id: string, messageId: string, pinned: boolean) =>
  http.post<unknown>(`${one(id)}/messages/${encodeURIComponent(messageId)}/pin`, { pinned });
/** Unread messages plus invitations waiting, for the menu badge. Muted groups stay quiet. */
export const getGroupsUnread = () =>
  getOverview().then((o) => o.groups.reduce((sum, g) => sum + (hasPref('muted', g.id) ? 0 : g.unreadCount), o.invitations.length));
export const loadGroupFile = (id: string, messageId: string) =>
  fetchBlob(`${one(id)}/messages/${encodeURIComponent(messageId)}/file`);
export const sendGroupFile = (id: string, file: File, clientMessageId: string) => {
  const form = new FormData();
  form.append('file', file);
  return http.post<GroupMessage>(`${one(id)}/files?clientMessageId=${clientMessageId}`, form);
};
export const setGroupAvatar = (id: string, file: File) => {
  const form = new FormData();
  form.append('file', file);
  return http.post<unknown>(`${one(id)}/avatar`, form);
};

/** Voice typing: the words come back to the composer; nothing is sent to the group. */
export interface VoiceTranscript {
  transcriptionId: string;
  provider: string;
  model: string;
  modelRevision: string | null;
  rawTranscript: string;
  cleanedTranscript: string;
  cleanupApplied: boolean;
  edits: Array<{ kind: 'hesitation' | 'repetition'; removed: string; start: number; end: number }>;
  warnings: string[];
  audioDurationMs: number;
  processingTimeMs: number;
  cleanupTimeMs: number;
}
export const getVoiceStatus = () => http.get<{ enabled: boolean }>(`${base}/voice/status`);
export const transcribeVoice = (id: string, wav: Blob, signal: AbortSignal) => {
  const form = new FormData();
  form.append('file', wav, 'voice.wav');
  return http.post<VoiceTranscript>(`${one(id)}/voice/transcriptions`, form, { signal });
};
