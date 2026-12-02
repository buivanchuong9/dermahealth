// Pure rules of the self-service skin analysis screen. No imports, so it is unit-testable.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Client-side check for quick feedback only; the server decides what it accepts. */
export function imageProblem(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.';
  }
  if (file.size === 0) return 'Ảnh bị rỗng, vui lòng chọn ảnh khác.';
  if (file.size > MAX_IMAGE_BYTES) return 'Ảnh quá lớn (tối đa 10 MB).';
  return null;
}

export interface ErrorView {
  message: string;
  /** Offer a "try again" button. Nothing is ever retried automatically. */
  retryable: boolean;
  /** The session cannot use this portal: stop and go to the sign-in page. */
  signOut: boolean;
}

const view = (message: string, retryable = false, signOut = false): ErrorView => ({
  message,
  retryable,
  signOut,
});

const BY_CODE: Record<string, ErrorView> = {
  AI_QUOTA_EXHAUSTED: view('Bạn đã dùng hết lượt phân tích AI trong kỳ này.'),
  AI_IMAGE_REJECTED: view(
    'Ảnh chưa dùng được. Hãy chụp rõ nét, đủ sáng, thấy rõ vùng da rồi gửi lại.',
  ),
  AI_SERVICE_UNAVAILABLE: view('Dịch vụ phân tích đang tạm gián đoạn. Bạn có thể thử lại.', true),
  AI_SERVICE_TIMEOUT: view('Phân tích mất quá nhiều thời gian. Bạn có thể thử lại.', true),
  AI_USAGE_BUSY: view('Hệ thống đang bận. Vui lòng đợi một chút rồi thử lại.', true),
  AI_RESULT_SAVE_FAILED: view(
    'Chưa lưu được kết quả và lượt dùng không bị tính. Bạn có thể thử lại.',
    true,
  ),
  RATE_LIMITED: view('Bạn thao tác quá nhanh. Đợi khoảng một phút rồi thử lại.', true),
  IDEMPOTENCY_PAYLOAD_MISMATCH: view('Nội dung đã thay đổi. Hãy bấm gửi lại để phân tích.'),
  PORTAL_MISMATCH: view('Bạn không thể thực hiện thao tác này ở cổng hiện tại.', false, true),
};

export function errorView(error: unknown): ErrorView {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (typeof code === 'string' && Object.hasOwn(BY_CODE, code)) return BY_CODE[code];
  if (status === 429) return BY_CODE.RATE_LIMITED;
  if (status === 503) return BY_CODE.AI_SERVICE_UNAVAILABLE;
  // No HTTP status means the request may never have arrived.
  if (typeof status !== 'number') {
    return view('Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại.', true);
  }
  return view('Không thể phân tích lúc này. Vui lòng kiểm tra lại thông tin.');
}

/** One Idempotency-Key per submission. A key is reused only by an explicit retry of the
 * same unchanged content. */
export function createSubmissionKeys(generate: () => string = () => crypto.randomUUID()) {
  let last: { signature: string; key: string } | null = null;
  return (signature: string, isRetry: boolean): string => {
    if (!isRetry || last?.signature !== signature) last = { signature, key: generate() };
    return last.key;
  };
}
