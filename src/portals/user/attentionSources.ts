import { noticeBody } from "../../features/attention/arrivals";
import type { MessageSource } from "../../features/attention/MessageNotifier";
import { listMyConversations } from "./messages/api";

/** Patient: conversations with the clinic. */
export const patientSources: MessageSource[] = [
  {
    key: "my",
    route: () => "/app/messages",
    load: async () =>
      (await listMyConversations()).map((c) => ({
        id: c.id,
        unread: c.unreadCount,
        stamp: c.lastMessageAt,
        title: c.assignedStaff?.name ?? c.clinic.name,
        body: noticeBody(null, c.lastMessagePreview ?? "Tin nhắn mới"),
      })),
  },
];
