import { http } from '../../../api/http';
import type { ConversationDetail, ConversationStatus, ConversationSummary } from '../../../api/chat';

export interface InboxPatient {
  id: string;
  code: string;
  name: string;
  dob: string;
  gender: string;
  /** Shown when the server sends it; initials otherwise. */
  avatarUrl?: string | null;
}

export type InboxItem = ConversationSummary & { assignedToMe: boolean; patient: InboxPatient };
export type InboxDetail = ConversationDetail & InboxItem;

export function listInbox(filter: { status?: ConversationStatus; unread?: boolean; cursor?: string }) {
  const query = new URLSearchParams({ limit: '30' });
  if (filter.status) query.set('status', filter.status);
  if (filter.unread) query.set('unread', 'true');
  if (filter.cursor) query.set('cursor', filter.cursor);
  return http.get<{ items: InboxItem[]; nextCursor: string | null }>(`/api/v1/chat/inbox?${query}`);
}

const action = (id: string, name: string, body?: unknown) =>
  http.post<unknown>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/${name}`, body);

export const claimConversation = (id: string) => action(id, 'claim');
export const closeConversation = (id: string) => action(id, 'close');
export const reopenConversation = (id: string) => action(id, 'reopen');
export const transferConversation = (id: string, staffUserId: string) =>
  action(id, 'transfer', { staffUserId });
export const listTransferTargets = (id: string) =>
  http.get<Array<{ id: string; displayName: string }>>(
    `/api/v1/chat/conversations/${encodeURIComponent(id)}/transfer-targets`,
  );
