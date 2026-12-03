import { http } from './http';
import type { RolePermission } from './ownerOperations';
import type { AuthUser, UpdateMeRequest, UpdatePreferencesRequest, UserPreferences } from './types';

export function getMe(): Promise<AuthUser> {
  return http.get<AuthUser>('/api/v1/me');
}

/** Quyền đang có hiệu lực của chính người gọi. Xem docs/api-phan-quyen.md. */
export async function getMyPermissions(): Promise<RolePermission[]> {
  const body = await http.get<{ permissions?: unknown }>('/api/v1/me/permissions');
  // Sai định dạng thì báo lỗi, không coi là "không có quyền nào".
  if (!Array.isArray(body?.permissions)) throw new Error('GET /me/permissions trả sai định dạng.');
  return body.permissions as RolePermission[];
}

export function updateMe(payload: UpdateMeRequest): Promise<AuthUser> {
  return http.patch<AuthUser>('/api/v1/me', payload);
}

export function enableMfa(): Promise<AuthUser> {
  return http.post<AuthUser>('/api/v1/me/mfa');
}

export function getMyPreferences(): Promise<UserPreferences> {
  return http.get<UserPreferences>('/api/v1/me/preferences');
}

export function updateMyPreferences(payload: UpdatePreferencesRequest): Promise<UserPreferences> {
  return http.put<UserPreferences>('/api/v1/me/preferences', payload);
}
