import { useAppState } from '../state/useAppState';
import { useRolePermissionSnapshot, hasEffectivePermission } from '../state/rolePermissionStore';
import { can, type Capability } from './capabilities';
import { requireBuildPortal } from './buildPortal';

/** Nút thao tác nào ứng với mã quyền nào trong ma trận của quản trị cấp cao. */
const ACTION_PERMISSION: Partial<Record<Capability, string>> = {
  'appointment.book': 'appointment.book',
  'encounter.create': 'encounter.create',
  'diagnosis.write': 'diagnosis.create',
  'clinical-order.create': 'clinical_order.create',
};

/** True when the active role holds the capability. Use it to hide or disable an action;
 * the backend still decides whether the request is allowed. */
export function useCan(capability: Capability): boolean {
  const { role, currentUser } = useAppState();
  const snapshot = useRolePermissionSnapshot();
  if (!can(role, capability, requireBuildPortal(), currentUser?.demoFullAccess)) return false;
  const code = ACTION_PERMISSION[capability];
  // Ma trận chỉ thu hẹp, không bao giờ nới thêm quyền.
  if (!code || !snapshot.own || role === 'super_administrator') return true;
  return hasEffectivePermission(snapshot.rows, [role], [code]);
}
