// Chat calls both portals use. Portal-specific calls live under src/portals/<portal>.
import { ensureAccessToken, fetchBlob, http, openStream } from "./http";
import { ApiError, apiErrorFromBody } from "./apiErrors";
import { forgetThread } from "./chatCache";

export type ConversationStatus = "open" | "waiting_patient" | "waiting_staff" | "closed";

export interface ConversationSummary {
  id: string;
  status: ConversationStatus;
  lastSeq: number;
  lastMessageAt: string;
  unreadCount: number;
  clinic: { id: string; name: string };
  assignedStaff: { id: string; name: string; avatarUrl?: string | null } | null;
  /** Lịch khám mà hội thoại thuộc về. Server chưa hỗ trợ chat theo lịch thì không có trường này. */
  appointment?: { id: string } | null;
  lastMessagePreview?: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  canManage: boolean;
  workingHours: Array<{ dayOfWeek: number; startMinute: number; endMinute: number }>;
  expectedResponseHours: number | null;
}

export interface ChatMessage {
  id: string;
  seq: number;
  senderRole: string;
  senderName: string | null;
  mine: boolean;
  clientMessageId: string | null;
  body: string;
  createdAt: string;
  deleted: boolean;
  attachmentCount: number;
  attachments: Array<{
    id: string;
    width: number;
    height: number;
    /** Absent on a server older than 2.9.8, which only had images. */
    kind?: "image" | "document";
    name?: string | null;
    size?: number;
  }>;
  replyTo?: QuotedMessage | null;
}

export interface QuotedMessage {
  seq: number;
  senderRole: string;
  senderName: string | null;
  excerpt: string;
  attachmentCount: number;
}

export interface Reaction {
  messageId: string;
  emoji: string;
  count: number;
  mine: boolean;
}

export interface MessagePage {
  /** Id các tin đã bị xoá, để máy bên kia gỡ theo. Server cũ không gửi. */
  deletedIds?: string[];
  /** The whole conversation's. Absent on a server older than 2.9.4. */
  reactions?: Reaction[];
  /** Newest pin first. Absent on a server older than 2.9.7. */
  pinned?: Array<QuotedMessage & { id: string }>;
  items: ChatMessage[];
  hasMore: boolean;
  status: ConversationStatus;
  lastSeq: number;
  assignedStaffId: string | null;
  /** Absent on a server older than 2.9.3. */
  peerReadSeq?: number;
  peerOnline?: boolean;
}

const conversationPath = (id: string) => `/api/v1/chat/conversations/${encodeURIComponent(id)}`;
const attachmentPath = (id: string) => `/api/v1/chat/attachments/${encodeURIComponent(id)}`;

export const getConversation = <T extends ConversationDetail = ConversationDetail>(id: string) =>
  http.get<T>(conversationPath(id));

export const PAGE_SIZE = 20;
/** Above any real sequence number: "before this" means the newest messages. */
export const LATEST = 2_147_483_647;

/** Messages newer than afterSeq. reactionsFromSeq: the oldest message the caller holds. */
export const listMessages = (id: string, afterSeq: number, reactionsFromSeq?: number, delta = false) =>
  http.get<MessagePage>(
    `${conversationPath(id)}/messages?afterSeq=${afterSeq}&limit=100` +
      (reactionsFromSeq ? `&reactionsFromSeq=${reactionsFromSeq}` : "") +
      (delta ? "&delta=true" : ""),
  );

/** One page of messages before beforeSeq, oldest first; hasMore means there are older ones. */
export const listOlderMessages = (id: string, beforeSeq: number) =>
  http.get<MessagePage>(`${conversationPath(id)}/messages?beforeSeq=${beforeSeq}&limit=${PAGE_SIZE}`);

export const pinMessage = (conversationId: string, messageId: string, pinned: boolean) =>
  http.post<unknown>(
    `${conversationPath(conversationId)}/messages/${encodeURIComponent(messageId)}/pin`,
    { pinned },
  );

export const getUnreadCount = () => http.get<{ count: number }>("/api/v1/chat/unread").then((r) => r.count);

export const sendMessage = (
  id: string,
  message: { clientMessageId: string; body?: string; attachmentIds?: string[]; replyToId?: string },
) => http.post<ChatMessage>(`${conversationPath(id)}/messages`, message);

export const deleteMessage = (conversationId: string, messageId: string) =>
  http.delete<unknown>(`${conversationPath(conversationId)}/messages/${encodeURIComponent(messageId)}`);

export const deleteConversation = async (id: string) => {
  await http.delete<unknown>(conversationPath(id));
  // What was deleted must not come back from memory when it is opened again.
  forgetThread(`patient:${id}`);
  forgetThread(`staff:${id}`);
};

export const reactToMessage = (conversationId: string, messageId: string, emoji: string | null) =>
  http.post<unknown>(
    `${conversationPath(conversationId)}/messages/${encodeURIComponent(messageId)}/reaction`,
    { emoji },
  );

export const markRead = (id: string, lastReadSeq: number) =>
  http.post<unknown>(`${conversationPath(id)}/read`, { lastReadSeq });

export const openConversationEvents = (id: string, signal: AbortSignal) =>
  openStream(`${conversationPath(id)}/events`, signal);

export const sendTyping = (id: string) =>
  http.post<unknown>(`${conversationPath(id)}/typing`);

export const discardAttachment = (id: string) => http.delete<unknown>(attachmentPath(id));

export const loadAttachment = (id: string, thumbnail: boolean, signal?: AbortSignal) =>
  fetchBlob(`${attachmentPath(id)}/content${thumbnail ? "?variant=thumb" : ""}`, signal);

/** Uploads one image. XMLHttpRequest, because fetch reports no upload progress. */
export async function uploadAttachment(
  conversationId: string,
  file: File,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<{ id: string }> {
  const token = await ensureAccessToken();
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${conversationPath(conversationId)}/attachments`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = undefined; // e.g. an HTML error page from the proxy
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.data) resolve(body.data);
      else if (xhr.status === 413) reject(new ApiError("Ảnh quá lớn (tối đa 10 MB).", 413));
      else reject(apiErrorFromBody(xhr.status, body));
    };
    xhr.onerror = () => reject(new ApiError("Mất kết nối khi tải ảnh lên.", 0));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
