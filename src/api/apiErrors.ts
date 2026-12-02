// Pure error vocabulary shared by the HTTP client and the screens. No imports
// from the rest of the app so it can be unit-tested on its own.

export const ERROR_CODES = {
  invalidCredentials: 'AUTH_INVALID_CREDENTIALS',
  portalMismatch: 'PORTAL_MISMATCH',
  sessionExpired: 'AUTH_SESSION_EXPIRED',
  rateLimited: 'RATE_LIMITED',
} as const;

/** One neutral message for a wrong portal: it never says which portal an account belongs to. */
export const PORTAL_MISMATCH_MESSAGE =
  'Bạn không thể thực hiện thao tác này ở cổng hiện tại.';

/** One neutral message for every failed sign-in: it never says whether the account exists. */
export const LOGIN_FAILED_MESSAGE = 'Email hoặc mật khẩu không đúng.';

const LOGIN_GENERIC_FAILURE = 'Đăng nhập thất bại. Vui lòng thử lại.';

export class ApiError extends Error {
  status: number;
  requestId?: string;
  code?: string;

  constructor(message: string, status: number, requestId?: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
    this.code = code;
  }
}

export function isPortalMismatch(error: unknown): boolean {
  return error instanceof ApiError && error.code === ERROR_CODES.portalMismatch;
}

/** Builds the error for a failed response. A portal mismatch always gets the neutral
 * message, whatever text the server sent. */
export function apiErrorFromBody(
  status: number,
  body: { message?: unknown; code?: unknown; requestId?: unknown; error?: { message?: unknown; code?: unknown } } | undefined,
): ApiError {
  const code = typeof body?.code === 'string' ? body.code : typeof body?.error?.code === 'string' ? body.error.code : undefined;
  const serverMessage = body?.message ?? body?.error?.message;
  const requestId = typeof body?.requestId === 'string' ? body.requestId : undefined;
  const message =
    code === ERROR_CODES.portalMismatch
      ? PORTAL_MISMATCH_MESSAGE
      : typeof serverMessage === 'string'
        ? serverMessage
        : `Request failed with status ${status}`;
  return new ApiError(message, status, requestId, code);
}

/** Message for the sign-in form. Every refusal (wrong password, unknown account, wrong
 * portal, locked account) shows the same text; only throttling and non-refusal failures differ. */
export function loginErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return LOGIN_GENERIC_FAILURE;
  if (error.code === ERROR_CODES.rateLimited || error.status === 429) return error.message;
  if (error.status === 401 || error.status === 403) return LOGIN_FAILED_MESSAGE;
  return LOGIN_GENERIC_FAILURE;
}
