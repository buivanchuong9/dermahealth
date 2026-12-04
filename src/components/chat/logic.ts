// Pure helpers for the chat screens, tested on their own.

export const MAX_BODY_LENGTH = 4000;
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const DOCUMENT_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'pptx'];
export const extensionOf = (name: string) => name.slice(name.lastIndexOf('.') + 1).toLowerCase();
export const isDocument = (name: string) => DOCUMENT_EXTENSIONS.includes(extensionOf(name));
export const FILE_ACCEPT = DOCUMENT_EXTENSIONS.map((ext) => `.${ext}`).join(',');

export function documentProblem(file: { name: string; size: number }): string | null {
  if (!isDocument(file.name)) return 'Chỉ nhận PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx).';
  if (file.size > MAX_IMAGE_BYTES) return 'Tệp quá lớn (tối đa 10 MB).';
  return null;
}

/** Why a chosen file cannot be sent, or null. The server checks the real content again. */
export function imageProblem(file: { name: string; type: string; size: number }): string | null {
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
    return 'Chưa hỗ trợ ảnh HEIC. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.';
  }
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.';
  if (file.size > MAX_IMAGE_BYTES) return 'Ảnh quá lớn (tối đa 10 MB).';
  return null;
}

/**
 * Files to attach from a paste, or none to let the text paste as usual. Copying from
 * Word or Excel puts a picture of the text on the clipboard too: there the text wins.
 */
export function pastedFiles<T extends { name: string }>(data: {
  files: ArrayLike<T>;
  getData: (type: string) => string;
}): T[] {
  const files = Array.from(data.files);
  const text = data.getData('text/plain').trim();
  // A file copied from a folder brings its own name along as text.
  const onlyNames = text.split(/[\r\n]+/).every((line) => files.some((file) => file.name === line.trim()));
  return !text || onlyNames ? files : [];
}

/** Adds newer copies over older ones and keeps the thread in sequence order. */
export function mergeBySeq<T extends { seq: number }>(current: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return current;
  const bySeq = new Map(current.map((item) => [item.seq, item]));
  for (const item of incoming) bySeq.set(item.seq, item);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

/** Drops deleted messages, and quotes of them held from before the deletion. */
export function withoutRemoved<
  T extends { id: string; seq: number; deleted: boolean; replyTo?: { seq: number } | null },
>(messages: T[], removed: ReadonlySet<string>): T[] {
  const gone = new Set(messages.filter((m) => m.deleted || removed.has(m.id)).map((m) => m.seq));
  return messages
    .filter((m) => !gone.has(m.seq))
    .map((m) => (m.replyTo && gone.has(m.replyTo.seq) ? { ...m, replyTo: null } : m));
}

const DAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export function formatWorkingHours(
  hours: Array<{ dayOfWeek: number; startMinute: number; endMinute: number }>,
): string {
  const byDay = new Map<number, string[]>();
  for (const slot of hours) {
    const list = byDay.get(slot.dayOfWeek) ?? [];
    list.push(`${clock(slot.startMinute)}–${clock(slot.endMinute)}`);
    byDay.set(slot.dayOfWeek, list);
  }
  return [...byDay].map(([day, slots]) => `${DAYS[day]} ${slots.join(', ')}`).join(' · ');
}

/**
 * Whether an inbox refresh brought a new unread message. `since` is the newest
 * activity already seen (null on the first load, which never rings); the open
 * conversation is left to its own thread.
 */
export function inboxArrivals(
  items: Array<{ id: string; unreadCount: number; lastMessageAt: string }>,
  since: string | null,
  openId: string | null,
): { ring: boolean; since: string } {
  return {
    ring:
      since !== null &&
      items.some((item) => item.id !== openId && item.unreadCount > 0 && item.lastMessageAt > since),
    since: items.reduce((max, item) => (item.lastMessageAt > max ? item.lastMessageAt : max), since ?? ''),
  };
}
