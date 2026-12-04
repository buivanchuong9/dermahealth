import {
  clearAccessToken,
  getAccessToken,
  isAccessTokenExpired,
  setAccessToken,
} from "./authToken";
import type { AuthSession } from "./types";
import { ApiError, apiErrorFromBody } from "./apiErrors";

export { ApiError };

// Always same-origin: each host proxies /api itself, so no base URL is configurable.
const API_BASE_URL = "";

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  retryAuth?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

const SESSION_REFRESH_ENDPOINT = "/api/v1/auth/session-refreshes";
let refreshPromise: Promise<string> | null = null;
let redirectingToLogin = false;

function redirectToLoginAfterSessionExpiry(): void {
  if (typeof window === "undefined" || redirectingToLogin) return;
  if (window.location.pathname === "/login") return;
  redirectingToLogin = true;
  window.location.replace("/login?reason=session-expired");
}

async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = request<AuthSession>(SESSION_REFRESH_ENDPOINT, {
      method: "POST",
      auth: false,
    })
      .then((session) => {
        setAccessToken(session.accessToken, session.accessTokenExpiresAt);
        return session.accessToken;
      })
      .catch((error) => {
        clearAccessToken();
        // Any failure to refresh — an expired refresh cookie (401), an
        // origin the backend won't trust for a cookie-authenticated request
        // (403 from CsrfOriginGuard), etc. — means this client can no longer
        // authenticate. Left unhandled here, that error re-throws with
        // whatever status the refresh endpoint happened to return, and the
        // *original* request's caller (e.g. useDermaTimeline's 403 handling)
        // then misreads it as if it were their own endpoint's 403 — turning
        // "your session can't be renewed" into a misleading "you don't have
        // permission for this patient's data". Routing to login here, for
        // every ApiError from the refresh call and not just 401, keeps that
        // distinction from leaking into unrelated feature error messages.
        if (error instanceof ApiError) {
          redirectToLoginAfterSessionExpiry();
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function request<T>(
  path: string,
  {
    method = "GET",
    body,
    auth = true,
    retryAuth = true,
    idempotencyKey,
    signal,
  }: RequestOptions = {},
): Promise<T> {
  const isFormData = body instanceof FormData;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }
  const requestIdempotencyKey =
    method === "GET" ? undefined : (idempotencyKey ?? crypto.randomUUID());
  if (requestIdempotencyKey) {
    headers["Idempotency-Key"] = requestIdempotencyKey;
  }
  if (auth) {
    let token = getAccessToken();
    if (!token || isAccessTokenExpired()) {
      token = await refreshAccessToken();
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    credentials: "include",
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  if (res.status === 401 && auth && retryAuth) {
    clearAccessToken();
    await refreshAccessToken();
    return request<T>(path, {
      method,
      body,
      auth,
      retryAuth: false,
      idempotencyKey: requestIdempotencyKey,
      signal,
    });
  }

  if (res.status === 401 && auth) {
    clearAccessToken();
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;

  if (!res.ok) {
    // Có thể quyền vừa bị thu hồi: báo để tải lại quyền ngay.
    if (res.status === 403 && auth && path !== "/api/v1/me/permissions") {
      window.dispatchEvent(new Event("dh:forbidden"));
    }
    throw apiErrorFromBody(res.status, json);
  }

  if (json && typeof json === "object" && "data" in json && json.data !== undefined) {
    return json.data as T;
  }
  return json as T;
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...options, method: "PATCH", body }),
  put: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...options, method: "PUT", body }),
  delete: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">,
  ) => request<T>(path, { ...options, method: "DELETE", body }),
};

/** A usable access token, refreshed first when needed (for XHR uploads). */
export async function ensureAccessToken(): Promise<string> {
  const token = getAccessToken();
  return token && !isAccessTokenExpired() ? token : refreshAccessToken();
}

/** An authenticated long-lived response the caller reads itself (server-sent events). */
export async function openStream(path: string, signal: AbortSignal): Promise<Response> {
  const token = await ensureAccessToken();
  return fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
    credentials: "include",
    cache: "no-store",
    signal,
  });
}

/** Authenticated download of a binary response, e.g. a protected image. */
export async function fetchBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  const token = await ensureAccessToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw new ApiError("Không tải được tệp.", res.status);
  return res.blob();
}
