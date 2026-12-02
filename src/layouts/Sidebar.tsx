import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Typography, Button, Divider, type MenuProps } from 'antd';
import {
  TriangleAlert,
} from 'lucide-react';
import { AppLogo } from '../components/brand';
import { useAppState } from '../state/useAppState';
import { can } from '../security/capabilities';
import { usePortalNavigation, type NavItem } from '../shared/navigation';
import { requireBuildPortal } from '../security/buildPortal';
import { doctorModuleAllowed } from '../domain/core/permission';
import { hasEffectivePermission, supportsModulePermissions, useRolePermissionSnapshot } from '../state/rolePermissionStore';

const { Sider } = Layout;
const { Text } = Typography;

function iconEl(Icon: NavItem['icon']) {
  return <Icon size={16} strokeWidth={2} />;
}

/**
 * The sidebar's content, independent of how it's framed on screen. Desktop
 * (`Sidebar`, below) mounts this inside a permanently-visible `Layout.Sider`;
 * `AppShell` mounts the exact same content inside an `antd Drawer` for
 * viewports below the `lg` breakpoint, so the two never drift apart into
 * two different navigation implementations. `onNavigate` is only passed by
 * the Drawer variant, to close the overlay after a nav pick.
 */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const nav = useNavigate();
  const location = useLocation();
  const { role, currentUser } = useAppState();
  const permissionSnapshot = useRolePermissionSnapshot();
  const portal = requireBuildPortal();
  const { main, bottom } = usePortalNavigation();
  const visible = (i: NavItem) => {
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
  const items = main
    .filter(visible)
    .map((i) => (i.children ? { ...i, children: i.children.filter(visible) } : i))
    .filter((i) => !i.children || i.children.length > 0);

  const goTo = (key: string) => {
    if (key.startsWith('group:')) return;
    nav(key);
    onNavigate?.();
  };

  const toMenuItems = (list: NavItem[]): NonNullable<MenuProps['items']> =>
    list.map((i) => ({
      key: i.key,
      icon: iconEl(i.icon),
      label: i.label,
      ...(i.children ? { children: toMenuItems(i.children) } : {}),
    }));

  const openKeys = items.filter((i) => i.children?.some((c) => c.key === location.pathname)).map((i) => i.key);

  return (
    <div className="app-sidebar">
      <div
        className="app-sidebar__brand"
        role="button"
        tabIndex={0}
        onClick={() => goTo('/app/dashboard')}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') goTo('/app/dashboard'); }}
        style={{ cursor: 'pointer' }}
      >
        <AppLogo size={42} />
        <div style={{ minWidth: 0 }}>
          <Text className="app-sidebar__brand-name">DermaHealth</Text>
          <Text className="app-sidebar__brand-tagline">Chăm sóc da toàn diện</Text>
        </div>
      </div>

      {role === 'patient' && (
        <div style={{ padding: '0 16px 10px' }}>
          <Button
            danger
            block
            icon={<TriangleAlert size={14} />}
            onClick={() => goTo('/app/care')}
            style={{ background: 'rgba(200,62,77,0.15)', borderColor: 'rgba(200,62,77,0.3)', color: '#f3a9b1', fontSize: 13 }}
          >
            Báo tình trạng bất thường
          </Button>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          defaultOpenKeys={openKeys}
          items={toMenuItems(items)}
          onClick={({ key }) => goTo(key)}
          style={{ background: 'transparent' }}
        />
      </div>

      <Divider style={{ borderColor: 'rgba(255,255,255,0.08)', margin: '8px 0' }} />
      <div style={{ paddingBottom: 12 }}>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={toMenuItems(bottom.filter(visible))}
          onClick={({ key }) => goTo(key)}
          style={{ background: 'transparent' }}
        />
      </div>
    </div>
  );
}

/** Desktop/tablet-up sidebar — permanently visible, in-flow. Below the `lg`
 * breakpoint `AppShell` renders `SidebarContent` inside a `Drawer` instead
 * and this component isn't mounted at all (see `AppShell.tsx`). */
export default function Sidebar() {
  return (
    <Sider width={260} theme="dark" style={{ background: '#0f2f4d' }}>
      <SidebarContent />
    </Sider>
  );
}
