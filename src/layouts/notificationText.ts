// How a notice is described to the person reading it. Pure, so it can be tested.

/** Delivery details mean something only when delivery went wrong. */
export const showsDelivery = (status: string): boolean => status === "failed" || status === "retrying";

const CHANNEL: Record<string, string> = {
  in_app: "Trong ứng dụng",
  email: "Email",
  sms: "Tin nhắn SMS",
  push: "Thông báo đẩy",
};

export const channelLabel = (channel: string): string => CHANNEL[channel] ?? "Kênh khác";

/** "Vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua", then the date. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return "Vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Hôm qua";
  if (days < 7) return `${days} ngày trước`;
  return new Date(then).toLocaleDateString("vi-VN");
}
