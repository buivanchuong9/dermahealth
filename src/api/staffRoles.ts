import { http } from './http';

export const STAFF_ROLES = {
  doctor: 'Bác sĩ',
  nurse: 'Y tá / Điều dưỡng',
  receptionist: 'Lễ tân',
  pharmacist: 'Dược sĩ',
  lab_technician: 'KTV xét nghiệm',
  imaging_technician: 'KTV chẩn đoán hình ảnh',
  care_coordinator: 'Điều phối chăm sóc',
  customer_care_employee: 'Chăm sóc khách hàng',
} as const;
export type StaffRole = keyof typeof STAFF_ROLES;

export interface Person { id: string; email: string; displayName: string }
export interface StaffPerson extends Person { memberships: Array<{ role: StaffRole; organizationId: string }> }
export interface RoleBoard {
  mfaEnabled: boolean;
  patients: Person[];
  staff: StaffPerson[];
  locations: Array<{ id: string; name: string; organizationId: string }>;
  departments: Array<{ id: string; name: string; organizationId: string; clinicLocationId: string | null }>;
}

const base = '/api/v1/owner/staff-roles';
export const getRoleBoard = (search: string) => http.get<RoleBoard>(`${base}?search=${encodeURIComponent(search)}`);
export const grantStaffRole = (body: {
  userId: string;
  role: StaffRole;
  clinicLocationId: string;
  departmentId?: string;
  licenseNumber?: string;
  reason: string;
  mfaCode: string;
}) => http.post<unknown>(base, body);
export const revokeStaffRole = (body: { userId: string; role: StaffRole; organizationId: string; reason: string; mfaCode: string }) =>
  http.post<unknown>(`${base}/revocations`, body);

export const beginMfa = () => http.post<{ secret: string; otpAuthUri: string }>('/api/v1/me/mfa');
export const confirmMfa = (code: string) => http.post<unknown>('/api/v1/me/mfa/confirmations', { code });
