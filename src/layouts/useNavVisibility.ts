import { useAppState } from '../state/useAppState';
import { can, type Capability } from '../security/capabilities';
import { requireBuildPortal } from '../security/buildPortal';
import { doctorModuleAllowed } from '../domain/core/permission';
import { hasEffectivePermission, supportsModulePermissions, useRolePermissionSnapshot } from '../state/rolePermissionStore';

/** Quy tắc ẩn/hiện mục điều hướng, dùng chung cho menu nhân viên và cổng bệnh nhân. */
export function useNavVisibility() {
  const { role, currentUser } = useAppState();
  const permissionSnapshot = useRolePermissionSnapshot();
  const portal = requireBuildPortal();
  return (i: { capability?: Capability; permissions?: string[] }) => {
    // Menu follows the ACTIVE role only (not every membership the account holds).
    // A group has no capability of its own: it shows when one of its children does.
    if (i.capability && !can(role, i.capability, portal, currentUser?.demoFullAccess)) return false;
    if (role === 'super_administrator') return true;
    if (!doctorModuleAllowed(role, i.permissions)) return false;
    const canEnforceModulePermission =
      permissionSnapshot.loaded &&
      supportsModulePermissions(permissionSnapshot.rows);
    if (canEnforceModulePermission && i.permissions?.length) {
      return hasEffectivePermission(permissionSnapshot.rows, [role], i.permissions);
    }
    return true;
  };
}
