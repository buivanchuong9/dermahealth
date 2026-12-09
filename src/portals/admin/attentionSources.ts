import { noticeBody } from "../../features/attention/arrivals";
import type { MessageSource } from "../../features/attention/MessageNotifier";
import { hasPref } from "./groups/prefs";
import { getOverview } from "./groups/api";
import { listInbox } from "./inbox/api";

/** Staff: patient conversations and internal groups. Defined once so identity is stable. */
export const staffSources: MessageSource[] = [
  {
    key: "inbox",
    route: (id) => `/app/inbox?open=${encodeURIComponent(id)}`,
    load: async () =>
      (await listInbox({})).items.map((c) => ({
        id: c.id,
        unread: c.unreadCount,
        stamp: c.lastMessageAt,
        title: c.patient.name,
        body: noticeBody(null, c.lastMessagePreview ?? "Tin nhắn mới"),
      })),
  },
  {
    key: "group",
    route: (id) => `/app/groups?open=${encodeURIComponent(id)}`,
    load: async () =>
      (await getOverview()).groups.map((g) => ({
        id: g.id,
        // A muted group stays quiet here as it does in the menu.
        unread: hasPref("muted", g.id) ? 0 : g.unreadCount,
        stamp: g.latest?.seq ?? 0,
        title: g.name,
        body: noticeBody(g.direct ? null : (g.latest?.senderName ?? null), g.latest?.preview ?? "Tin nhắn mới"),
      })),
  },
];
