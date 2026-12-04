import { http } from '../../../api/http';
import type { ConversationDetail, ConversationSummary } from '../../../api/chat';

export const listMyConversations = () => http.get<ConversationSummary[]>('/api/v1/chat/my/conversations');

export const listChatClinics = () =>
  http.get<Array<{ organizationId: string; name: string }>>('/api/v1/chat/my/clinics');

export const startConversation = (organizationId: string, appointmentId?: string) =>
  http.post<ConversationDetail>('/api/v1/chat/my/conversations', { organizationId, ...(appointmentId && { appointmentId }) });
