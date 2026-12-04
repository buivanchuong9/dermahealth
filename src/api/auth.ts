import { http } from './http';
import { clearAccessToken, setAccessToken } from './authToken';
import { clearChatCache } from './chatCache';
import type {
  AuthSession,
  ForgotPasswordRequest,
  LoginRequest,
  LogoutAllRequest,
} from './types';

export async function login(payload: LoginRequest): Promise<AuthSession> {
  const session = await http.post<AuthSession>('/api/v1/auth/sessions', payload, { auth: false });
  // Whoever signed in before in this tab must leave nothing behind.
  clearChatCache();
  setAccessToken(session.accessToken, session.accessTokenExpiresAt);
  return session;
}

export function forgotPassword(payload: ForgotPasswordRequest): Promise<{ accepted: boolean }> {
  return http.post<{ accepted: boolean }>('/api/v1/auth/forgot-password', payload, {
    auth: false,
  });
}

/** Ends every session of the account on THIS portal only; the other portal's sessions stay signed in. */
export async function logoutAllSessions(payload: LogoutAllRequest): Promise<void> {
  await http.delete<void>('/api/v1/auth/sessions', payload);
  clearAccessToken();
}

export async function logoutCurrentSession(): Promise<void> {
  try {
    await http.delete<void>('/api/v1/auth/sessions/current');
  } finally {
    clearAccessToken();
  }
}

export async function refreshSession(): Promise<AuthSession> {
  const session = await http.post<AuthSession>(
    '/api/v1/auth/session-refreshes',
    undefined,
    { auth: false },
  );
  setAccessToken(session.accessToken, session.accessTokenExpiresAt);
  return session;
}

/** Sets the first password of an invited staff account. */
export function activateInvitation(payload: { token: string; password: string }): Promise<void> {
  return http.post<void>('/api/v1/auth/invitations/activation', payload, { auth: false });
}

/** Completes a password reset. The server ends the account's sessions on every portal. */
export function resetPassword(payload: { token: string; newPassword: string }): Promise<void> {
  return http.post<void>('/api/v1/auth/reset-password', payload, { auth: false });
}
