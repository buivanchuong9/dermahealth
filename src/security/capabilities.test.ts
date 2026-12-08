import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPABILITIES_BY_ROLE,
  PORTAL_ROLES,
  can,
  rolesForPortal,
  roleBelongsToPortal,
  type Capability,
} from './capabilities.ts';
import { resolvePortal } from './portal.ts';

const ALL_CAPABILITIES = [...new Set(Object.values(CAPABILITIES_BY_ROLE).flat())] as Capability[];

test('every role belongs to exactly one portal', () => {
  for (const role of Object.keys(CAPABILITIES_BY_ROLE) as Array<keyof typeof CAPABILITIES_BY_ROLE>) {
    const portals = (['user', 'admin'] as const).filter((p) => roleBelongsToPortal(role, p));
    assert.equal(portals.length, 1, `${role} must be on exactly one portal`);
  }
  assert.deepEqual(PORTAL_ROLES.user, ['patient']);
});

test('the user portal exposes patient screens only; the admin portal staff screens only', () => {
  for (const capability of ALL_CAPABILITIES) {
    for (const role of Object.keys(CAPABILITIES_BY_ROLE) as Array<keyof typeof CAPABILITIES_BY_ROLE>) {
      if (role === 'patient') assert.equal(can(role, capability, 'admin'), false);
      else assert.equal(can(role, capability, 'user'), false);
    }
  }
  assert.equal(can('patient', 'screen.ai-analysis', 'user'), true);
  assert.equal(can('doctor', 'screen.doctor-review', 'admin'), true);
});

test('every role but the lab technician and pharmacist may use the self-service skin analysis on its own portal', () => {
  for (const role of Object.keys(CAPABILITIES_BY_ROLE) as Array<keyof typeof CAPABILITIES_BY_ROLE>) {
    // These two are limited to their own workplace on purpose.
    if (role === 'lab_technician' || role === 'pharmacist') continue;
    const portal = roleBelongsToPortal(role, 'user') ? 'user' : 'admin';
    assert.equal(can(role, 'screen.ai-analysis', portal), true, role);
  }
});

test('the lab technician reaches the laboratory and nothing clinical', () => {
  assert.equal(can('lab_technician', 'screen.lab', 'admin'), true);
  for (const screen of ['screen.dashboard', 'screen.visits', 'screen.records', 'screen.patients', 'screen.work-queue'] as Capability[]) {
    assert.equal(can('lab_technician', screen, 'admin'), false, screen);
  }
});

test('the pharmacist reaches the pharmacy and nothing clinical', () => {
  assert.equal(can('pharmacist', 'screen.pharmacy', 'admin'), true);
  for (const screen of ['screen.dashboard', 'screen.visits', 'screen.records', 'screen.patients', 'screen.work-queue'] as Capability[]) {
    assert.equal(can('pharmacist', screen, 'admin'), false, screen);
  }
  assert.equal(can('doctor', 'screen.pharmacy', 'admin'), false);
});

test('a role granted nothing in the map is denied', () => {
  assert.equal(can('system_administrator', 'screen.patients', 'admin'), false);
  assert.equal(can('nurse', 'screen.owner', 'admin'), false);
});

test('super_administrator holds no clinical or booking write action', () => {
  const writes: Capability[] = [
    'appointment.book',
    'encounter.create',
    'diagnosis.write',
    'clinical-order.create',
    'allergy.record',
    'allergy.verify',
    'lifetime-record.edit',
  ];
  for (const capability of writes) {
    assert.equal(can('super_administrator', capability, 'admin'), false, capability);
  }
  assert.equal(can('super_administrator', 'screen.owner', 'admin'), true);
});

test('creating an encounter is limited to receptionist, doctor and medical_administrator', () => {
  const allowed = (Object.keys(CAPABILITIES_BY_ROLE) as Array<keyof typeof CAPABILITIES_BY_ROLE>)
    .filter((role) => can(role, 'encounter.create', roleBelongsToPortal(role, 'user') ? 'user' : 'admin'))
    .sort();
  assert.deepEqual(allowed, ['doctor', 'medical_administrator', 'receptionist']);
});

test('only a clinician verifies allergies; a receptionist cannot record them', () => {
  assert.equal(can('receptionist', 'allergy.record', 'admin'), false);
  assert.equal(can('patient', 'allergy.verify', 'user'), false);
  assert.equal(can('nurse', 'allergy.verify', 'admin'), true);
});

test('a mixed account keeps only the roles of the build portal', () => {
  assert.deepEqual(rolesForPortal(['patient', 'doctor'], 'user'), ['patient']);
  assert.deepEqual(rolesForPortal(['patient', 'doctor'], 'admin'), ['doctor']);
});

test('the build flag only accepts known portals', () => {
  assert.equal(resolvePortal('user'), 'user');
  assert.equal(resolvePortal('admin'), 'admin');
  for (const bad of [undefined, '', 'USER', 'staff', 'user ', null, 1]) {
    assert.equal(resolvePortal(bad), null, String(bad));
  }
});

test('demo full access widens only the super administrator on the admin portal', () => {
  assert.equal(can('super_administrator', 'diagnosis.write', 'admin', true), true);
  assert.equal(can('super_administrator', 'encounter.create', 'admin', true), true);
  assert.equal(can('super_administrator', 'diagnosis.write', 'admin', false), false);
  assert.equal(can('super_administrator', 'diagnosis.write', 'user', true), false);
  assert.equal(can('nurse', 'screen.owner', 'admin', true), false);
  assert.equal(can('patient', 'screen.owner', 'user', true), false);
});

test('patient messages: patients get their thread, clinic chat roles the inbox, nobody else', () => {
  assert.equal(can('patient', 'screen.messages', 'user'), true);
  assert.equal(can('patient', 'screen.inbox', 'user'), false);
  for (const role of ['doctor', 'nurse', 'medical_administrator'] as const) {
    assert.equal(can(role, 'screen.inbox', 'admin'), true);
    assert.equal(can(role, 'screen.messages', 'admin'), false);
  }
  for (const role of ['super_administrator', 'receptionist', 'system_administrator'] as const) {
    assert.equal(can(role, 'screen.inbox', 'admin'), false);
  }
  // Demo full access never opens patient messages.
  assert.equal(can('super_administrator', 'screen.inbox', 'admin', true), false);
});

test('staff groups include the director, who still has no patient inbox', () => {
  for (const role of ['doctor', 'nurse', 'medical_administrator', 'super_administrator'] as const) {
    assert.equal(can(role, 'screen.groups', 'admin'), true);
  }
  assert.equal(can('super_administrator', 'screen.inbox', 'admin'), false);
  assert.equal(can('patient', 'screen.groups', 'user'), false);
});

test('the call room is open to the people a call can seat', () => {
  assert.equal(can('patient', 'screen.meeting', 'user'), true);
  for (const role of ['doctor', 'nurse'] as const) assert.equal(can(role, 'screen.meeting', 'admin'), true, role);
  for (const role of ['receptionist', 'pharmacist', 'lab_technician', 'super_administrator'] as const) {
    assert.equal(can(role, 'screen.meeting', 'admin'), false, role);
  }
  // Joining a call does not give a nurse the consultation screen.
  assert.equal(can('nurse', 'screen.consultation', 'admin'), false);
});
