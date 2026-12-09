// Notices from the operating system, so a message or a call is noticed from another tab or
// another window. They say only that something arrived, never what it says: a locked
// screen or a shared monitor must not show a patient's words.

const ASKED_KEY = "notify.asked";
const PREVIEW_KEY = "notify.preview";

/** Whether a notice shows who wrote and what, or only that something came. On by default, like a chat app. */
export function previewEnabled(): boolean {
  try {
    return localStorage.getItem(PREVIEW_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setPreviewEnabled(on: boolean): void {
  try {
    localStorage.setItem(PREVIEW_KEY, on ? "on" : "off");
  } catch {
    // Not remembered; harmless.
  }
}

export const notificationsSupported = () => typeof Notification !== "undefined";
export const notificationPermission = (): NotificationPermission | "unsupported" =>
  notificationsSupported() ? Notification.permission : "unsupported";

/** Must run from a click or key press; the browser refuses otherwise. */
export async function askNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Asks once, on the first touch of the page, if the person has never been asked. */
export function askOnFirstTouch(): () => void {
  if (!notificationsSupported() || Notification.permission !== "default") return () => undefined;
  try {
    if (localStorage.getItem(ASKED_KEY)) return () => undefined;
  } catch {
    // Private mode: ask each time rather than never.
  }
  const ask = () => {
    remove();
    try {
      localStorage.setItem(ASKED_KEY, "1");
    } catch {
      // Not remembered; harmless.
    }
    void askNotificationPermission();
  };
  const remove = () => {
    document.removeEventListener("pointerdown", ask);
    document.removeEventListener("keydown", ask);
  };
  document.addEventListener("pointerdown", ask, { once: true });
  document.addEventListener("keydown", ask, { once: true });
  return remove;
}

/** Only when the person is not looking at this page; a notice over what they read is noise. */
export function notifyAway(
  title: string,
  options: { body?: string; tag: string; sticky?: boolean; onClick?: () => void },
): void {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  try {
    const shown = new Notification(title, {
      body: options.body,
      tag: options.tag,
      requireInteraction: options.sticky,
      icon: "/logo-mark.png",
    });
    shown.onclick = () => {
      window.focus();
      shown.close();
      options.onClick?.();
    };
  } catch {
    // Some mobile browsers only allow notices through a service worker.
  }
}
