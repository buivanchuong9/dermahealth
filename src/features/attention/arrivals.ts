// Which conversations got something new since the last look. Pure, so it can be tested.

export interface Watched {
  id: string;
  /** Unread messages in it now. */
  unread: number;
  /** Grows with every message (a sequence number or a time), so a reply to a read chat counts. */
  stamp: string | number;
  title: string;
  body: string;
}

export type Snapshot = Map<string, { unread: number; stamp: string | number }>;

/**
 * `previous` is null on the first look: what was already waiting is shown in the counts,
 * not announced. After that, a conversation with unread messages whose stamp moved on
 * (or that was not there before) is an arrival.
 */
export function arrivalsOf(previous: Snapshot | null, current: readonly Watched[]) {
  const next: Snapshot = new Map(current.map((c) => [c.id, { unread: c.unread, stamp: c.stamp }]));
  if (!previous) return { arrivals: [] as Watched[], next };
  const arrivals = current.filter((c) => {
    if (c.unread <= 0) return false;
    const before = previous.get(c.id);
    return !before || c.stamp > before.stamp || c.unread > before.unread;
  });
  return { arrivals, next };
}

/** "Name: words", cut to fit a notice; a direct chat has no need to repeat the name. */
export function noticeBody(sender: string | null, preview: string, max = 120): string {
  const text = preview.replace(/\s+/g, " ").trim();
  const cut = text.length > max ? `${text.slice(0, max - 1)}…` : text;
  return sender ? `${sender}: ${cut}` : cut;
}
