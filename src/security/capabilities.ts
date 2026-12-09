// The single role -> capability map. Routes, navigation items and action buttons
// ask `can(role, capability)`; nothing else in the app checks a role name.
//
// This is UX only. The backend authorizes every request; a capability granted
// here never widens what the API allows. Mirror backend changes by hand.
import type { UserRole } from '../domain/core/role';
import type { Portal } from './portal';

/** Screens (route access) and actions (buttons). */
export type Capability =
  // screens
  | 'screen.dashboard'
  | 'screen.patients'
  | 'screen.appointments'
  | 'screen.consultation'
  // the video call room; who is let into a call is the server's decision
  | 'screen.meeting'
  | 'screen.ai-analysis'
  | 'screen.doctor-review'
  | 'screen.journey'
  | 'screen.records'
  | 'screen.progress'
  | 'screen.care'
  | 'screen.workflow'
  | 'screen.work-queue'
  | 'screen.reception'
  | 'screen.queue'
  | 'screen.practitioner-schedule'
  | 'screen.staff'
  | 'screen.owner'
  | 'screen.system-load'
  | 'screen.profile'
  | 'screen.settings'
  | 'screen.support'
  // patient <-> clinic chat: the patient's own thread, and the staff inbox
  | 'screen.messages'
  | 'screen.inbox'
  // staff-only group chat
  | 'screen.groups'
  // examination process, and clinic rooms with their shifts
  | 'screen.visits'
  | 'screen.clinic-rooms'
  // laboratory: samples and results
  | 'screen.lab'
  // pharmacy: products, suggestions on signed visits, orders
  | 'screen.pharmacy'
  // patient shop: browse and order clinic products
  | 'screen.store'
  // actions
  | 'appointment.book'
  | 'encounter.create'
  | 'diagnosis.write'
  | 'clinical-order.create'
  | 'allergy.record'
  | 'allergy.verify'
  | 'lifetime-record.edit';

/** Roles each portal may serve. The admin set is every role except patient, so a role
 * added to `UserRole` lands on the admin portal and can never be left without one. */
const PATIENT_ROLE: UserRole = 'patient';

const STAFF_ROLES = [
  'super_administrator',
  'doctor',
  'nurse',
  'receptionist',
  'lab_technician',
  'imaging_technician',
  'pharmacist',
  'care_coordinator',
  'customer_care_employee',
  'medical_administrator',
  'system_administrator',
  'clinical_process_designer',
] as const satisfies readonly UserRole[];

export const PORTAL_ROLES: Record<Portal, readonly UserRole[]> = {
  user: [PATIENT_ROLE],
  admin: STAFF_ROLES,
};

export function roleBelongsToPortal(role: UserRole, portal: Portal): boolean {
  return PORTAL_ROLES[portal].includes(role);
}

const EVERYONE: readonly Capability[] = [
  'screen.dashboard',
  'screen.journey',
  'screen.records',
  // Self-service AI analysis of one's own skin: open to every role on both portals.
  'screen.ai-analysis',
  'screen.profile',
  'screen.settings',
  'screen.support',
];

// `Record<UserRole, ...>` makes the compiler fail when a role is added without a row here.
// super_administrator has read access and platform administration only: no clinical
// or booking write action appears in its row.
export const CAPABILITIES_BY_ROLE: Record<UserRole, readonly Capability[]> = {
  patient: [
    ...EVERYONE,
    'screen.visits',
    'screen.appointments',
    'screen.store',
    'screen.consultation',
    'screen.meeting',
    'screen.progress',
    'screen.care',
    'screen.messages',
    'appointment.book',
    'allergy.record',
  ],
  doctor: [
    ...EVERYONE,
    'screen.visits',
    'screen.inbox',
    'screen.groups',
    'screen.patients',
    'screen.consultation',
    'screen.meeting',
    'screen.doctor-review',
    'screen.workflow',
    'screen.work-queue',
    'screen.queue',
    'screen.practitioner-schedule',
    'encounter.create',
    'diagnosis.write',
    'clinical-order.create',
    'allergy.record',
    'allergy.verify',
    'lifetime-record.edit',
  ],
  nurse: [
    ...EVERYONE,
    'screen.meeting',
    'screen.visits',
    'screen.inbox',
    'screen.groups',
    'screen.workflow',
    'screen.work-queue',
    'screen.queue',
    'allergy.record',
    'allergy.verify',
  ],
  receptionist: [
    ...EVERYONE,
    'screen.visits',
    'screen.appointments',
    'screen.consultation',
    'screen.workflow',
    'screen.work-queue',
    'screen.reception',
    'screen.queue',
    'appointment.book',
    'encounter.create',
  ],
  // Phòng xét nghiệm chỉ làm việc ở màn xét nghiệm; không có màn khám, bệnh án hay quy trình.
  lab_technician: ['screen.lab', 'screen.profile', 'screen.settings', 'screen.support'],
  imaging_technician: [...EVERYONE, 'screen.workflow', 'screen.work-queue'],
  // Dược sĩ chỉ làm việc với thuốc và sản phẩm; phiếu khám xem qua API nhà thuốc (bản rút gọn).
  pharmacist: ['screen.pharmacy', 'screen.profile', 'screen.settings', 'screen.support'],
  care_coordinator: [...EVERYONE, 'screen.care', 'screen.workflow', 'screen.work-queue'],
  customer_care_employee: [...EVERYONE, 'screen.care'],
  medical_administrator: [
    ...EVERYONE,
    'screen.visits', 'screen.clinic-rooms', 'screen.lab', 'screen.pharmacy',
    'screen.inbox',
    'screen.groups',
    'screen.care',
    'screen.workflow',
    'screen.work-queue',
    'screen.reception',
    'screen.queue',
    'screen.practitioner-schedule',
    'screen.staff',
    'encounter.create',
  ],
  system_administrator: [...EVERYONE],
  clinical_process_designer: [...EVERYONE, 'screen.workflow'],
  super_administrator: [
    ...EVERYONE,
    'screen.visits', 'screen.clinic-rooms', 'screen.lab', 'screen.pharmacy',
    'screen.appointments',
    'screen.care',
    'screen.workflow',
    'screen.reception',
    'screen.queue',
    'screen.practitioner-schedule',
    'screen.staff',
    'screen.groups',
    'screen.owner',
    'screen.system-load',
  ],
};

/** True when `role` holds `capability` on `portal`. A role the portal does not serve holds nothing. */
export function can(
  role: UserRole,
  capability: Capability,
  portal: Portal,
  demoFullAccess = false,
): boolean {
  if (!roleBelongsToPortal(role, portal)) return false;
  // Demo mode (reported by the server for one account): every staff capability, admin portal only.
  // Patient messages are never part of it: the server refuses a platform administrator.
  if (demoFullAccess && portal === 'admin' && role === 'super_administrator' && capability !== 'screen.inbox' && capability !== 'screen.system-load') {
    return STAFF_ROLES.some((staff) => CAPABILITIES_BY_ROLE[staff].includes(capability));
  }
  return CAPABILITIES_BY_ROLE[role].includes(capability);
}

/** Keeps only the roles the portal serves, so a mixed account is reduced to the
 * roles that apply to this build. */
export function rolesForPortal(roles: readonly UserRole[], portal: Portal): UserRole[] {
  return roles.filter((role) => roleBelongsToPortal(role, portal));
}

/** Roles that hold `capability` on `portal`; used to word "who can use this" messages. */
export function rolesWith(capability: Capability, portal: Portal): UserRole[] {
  return PORTAL_ROLES[portal].filter((role) => can(role, capability, portal));
}
