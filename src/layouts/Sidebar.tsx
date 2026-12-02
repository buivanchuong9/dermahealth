import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Typography, Button, Divider, type MenuProps } from 'antd';
import {
  Home, User, Cpu, Activity, TrendingUp, Heart, Calendar,
  Settings, MessageCircle, TriangleAlert, MapPinned,
  Stethoscope, ListChecks, Workflow,
  MonitorPlay, KeyRound, UserPlus, Clock,
} from 'lucide-react';
import { AppLogo } from '../components/brand';
import { useAppState } from '../state/useAppState';
import { can, type Capability } from '../security/capabilities';
import { requireBuildPortal } from '../security/buildPortal';
import { doctorModuleAllowed } from '../domain/core/permission';
import { hasEffectivePermission, supportsModulePermissions, useRolePermissionSnapshot } from '../state/rolePermissionStore';

const { Sider } = Layout;
const { Text } = Typography;

interface NavItem {
  key: string;
  label: string;
  icon: typeof Home;
  capability?: Capability;
  permissions?: string[];
  children?: NavItem[];
}

const NAV_MAIN: NavItem[] = [
  { key: '/app/dashboard', label: 'Tổng quan', icon: Home, capability: 'screen.dashboard', permissions: ['module.dashboard.view'] },
  { key: '/app/appointments', label: 'Lịch hẹn', icon: Calendar, capability: 'screen.appointments', permissions: ['module.appointments.access'] },
  {
    key: 'group:exam', label: 'Khám bệnh', icon: Stethoscope,
    children: [
      { key: '/app/journey', label: 'Tiến trình khám bệnh', icon: MapPinned, capability: 'screen.journey', permissions: ['module.journey.access'] },
      { key: '/app/ai-analysis', label: 'Phân tích da bằng AI', icon: Cpu, capability: 'screen.ai-analysis', permissions: ['module.ai_analysis.access'] },
      { key: '/app/patients', label: 'Danh sách bệnh nhân', icon: User, capability: 'screen.patients' },
      { key: '/app/doctor-review', label: 'Xem xét & Chẩn đoán', icon: Stethoscope, capability: 'screen.doctor-review', permissions: ['module.doctor_review.access'] },
    ],
  },
  {
    key: 'group:treatment', label: 'Điều trị', icon: Activity,
    children: [
      { key: '/app/records', label: 'Bệnh án trọn đời', icon: Activity, capability: 'screen.records', permissions: ['module.records.access'] },
      { key: '/app/progress', label: 'Theo dõi tiến triển', icon: TrendingUp, capability: 'screen.progress', permissions: ['module.progress.access'] },
      { key: '/app/care', label: 'Chăm sóc sau khám', icon: Heart, capability: 'screen.care', permissions: ['module.care.access'] },
    ],
  },
  {
    key: 'group:workflow', label: 'Quy trình', icon: Workflow,
    children: [
      { key: '/app/work-queue', label: 'Hàng đợi công việc', icon: ListChecks, capability: 'screen.work-queue', permissions: ['module.work_queue.access'] },
    ],
  },
  {
    key: 'group:operations', label: 'Vận hành phòng khám', icon: MonitorPlay,
    children: [
      { key: '/app/reception', label: 'Tiếp đón & cấp số', icon: User, capability: 'screen.reception', permissions: ['module.reception.access'] },
      { key: '/app/clinic-queue', label: 'Gọi số & điều phối', icon: MonitorPlay, capability: 'screen.queue', permissions: ['module.queue.access'] },
      { key: '/app/practitioner-schedule', label: 'Lịch làm việc bác sĩ', icon: Clock, capability: 'screen.practitioner-schedule', permissions: ['module.practitioner_schedule.access'] },
    ],
  },
  {
    key: 'group:administration', label: 'Quản trị hệ thống', icon: KeyRound,
    children: [
      { key: '/app/staff', label: 'Quản lý nhân sự', icon: UserPlus, capability: 'screen.staff', permissions: ['module.staff.access'] },
      { key: '/app/owner', label: 'Owner Control Center', icon: KeyRound, capability: 'screen.owner', permissions: ['module.owner.access'] },
    ],
  },
];

const NAV_BOTTOM: NavItem[] = [
  { key: '/app/support', label: 'Hỗ trợ', icon: MessageCircle, capability: 'screen.support', permissions: ['module.support.access'] },
  { key: '/app/settings', label: 'Cài đặt', icon: Settings, capability: 'screen.settings', permissions: ['module.settings.access'] },
];

function iconEl(Icon: typeof Home) {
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
  const { role } = useAppState();
  const permissionSnapshot = useRolePermissionSnapshot();
  const portal = requireBuildPortal();
  const visible = (i: NavItem) => {
    // Menu follows the ACTIVE role only (not every membership the account holds).
    // A group has no capability of its own: it shows when one of its children does.
    if (i.capability && !can(role, i.capability, portal)) return false;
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
  const items = NAV_MAIN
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
          items={toMenuItems(NAV_BOTTOM.filter(visible))}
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
