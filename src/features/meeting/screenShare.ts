// What went wrong when starting a screen share, in words the person can act on.
// No imports, so node --test can run it.

export type ScreenShareFailure =
  /** The person closed the picker or the browser refused; nothing is being shared. */
  | "declined"
  /** This browser or device cannot share a screen. */
  | "unsupported"
  /** The server has not admitted this connection to publish (yet), or no longer does. */
  | "not_admitted"
  | "failed";

export const SCREEN_SHARE_TEXT: Record<ScreenShareFailure, string> = {
  declined: "Chưa chia sẻ màn hình: bạn đã đóng hộp chọn hoặc trình duyệt không cho phép.",
  unsupported: "Trình duyệt hoặc thiết bị này không hỗ trợ chia sẻ màn hình.",
  not_admitted: "Chưa được phép chia sẻ màn hình trong cuộc gọi này. Hãy thử lại sau ít giây.",
  failed: "Không chia sẻ được màn hình. Vui lòng thử lại.",
};

/** Browsers that cannot capture a display have no getDisplayMedia. */
export function canShareScreen(mediaDevices: { getDisplayMedia?: unknown } | undefined | null): boolean {
  return typeof mediaDevices?.getDisplayMedia === "function";
}

export function screenShareFailureOf(error: unknown): ScreenShareFailure {
  const name = typeof error === "object" && error && "name" in error ? String(error.name) : "";
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  // Chrome, Firefox and Safari answer a closed picker and a refusal the same way.
  if (name === "NotAllowedError" || name === "AbortError" || /permission denied|cancel/.test(message)) {
    return /publish|not allowed to publish|permission to publish/.test(message) ? "not_admitted" : "declined";
  }
  if (name === "NotSupportedError" || name === "TypeError" || /not supported|unsupported/.test(message)) {
    return "unsupported";
  }
  if (/publish|permission|timed out|no response from server/.test(message)) return "not_admitted";
  return "failed";
}

/**
 * How to ask for a screen and its sound. Sound of the whole computer also holds the voices
 * of this call, which everyone would then hear back. It is offered only where the browser
 * can leave this page's own sound out (`restrictOwnAudio`); a tab's sound never has them.
 */
export function screenCaptureOptions(supported: object | undefined) {
  const ownAudioLeftOut = !!supported && "restrictOwnAudio" in supported;
  return {
    // Music and video, not a voice: the voice filters would mangle it.
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      ...(ownAudioLeftOut ? { restrictOwnAudio: true } : {}),
    },
    systemAudio: ownAudioLeftOut ? ("include" as const) : ("exclude" as const),
    surfaceSwitching: "include" as const,
    selfBrowserSurface: "exclude" as const,
    contentHint: "detail" as const,
  };
}

/** Shown to the sharer when the share went out without sound. */
export const SCREEN_SHARE_SILENT_TEXT =
  "Đang chia sẻ không có tiếng. Muốn mọi người nghe được: dùng Chrome hoặc Edge, bấm chia sẻ lại, chọn thẻ (tab) đang phát và bật “Chia sẻ cả âm thanh”.";
