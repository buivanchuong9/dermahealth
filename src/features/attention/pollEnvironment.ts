import type { PollerEnvironment } from "../../components/chat/polling";
import { clearSteadyTimeout, setSteadyTimeout } from "./timers";

/**
 * For pollers that must keep watching while the tab is in the background (unread counts,
 * incoming calls): never paused by visibility, and not slowed by the browser.
 */
export const watchingEnvironment: PollerEnvironment = {
  isVisible: () => true,
  onVisibilityChange(listener) {
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  },
  setTimer: (callback, ms) => setSteadyTimeout(callback, ms),
  clearTimer: (handle) => clearSteadyTimeout(handle as number),
};

/** Quick while the page is in front, gentler when it is not. */
export const watchingInterval = (visibleMs = 8_000, hiddenMs = 10_000) => () =>
  document.visibilityState === "visible" ? visibleMs : hiddenMs;
