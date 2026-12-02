import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button, ConfigProvider, Drawer, Dropdown, Grid, Tooltip } from 'antd';
import {
  Activity, Calendar, ChevronDown, Cpu, Heart, Home, LayoutGrid, MapPinned,
  MessageCircle, Settings, TrendingUp, TriangleAlert, User,
} from 'lucide-react';
import { AppLogo } from '../components/brand';
import type { Capability } from '../security/capabilities';
import TopHeader from './TopHeader';
import { ContentLoadingFallback } from './RouteFallback';
import { useNavVisibility } from './useNavVisibility';
import './patientShell.css';
import './patientRadius.css';

interface PatientNavItem {
  key: string;
  label: string;
  short?: string;
  icon: typeof Home;
  capability: Capability;
  permissions?: string[];
}

const MAIN: PatientNavItem[] = [
  { key: '/app/dashboard', label: 'Trang chủ', icon: Home, capability: 'screen.dashboard', permissions: ['module.dashboard.view'] },
  { key: '/app/ai-analysis', label: 'Phân tích da AI', short: 'Soi da', icon: Cpu, capability: 'screen.ai-analysis' },
  { key: '/app/appointments', label: 'Lịch hẹn', icon: Calendar, capability: 'screen.appointments', permissions: ['module.appointments.access'] },
  { key: '/app/records', label: 'Hồ sơ trọn đời', short: 'Hồ sơ', icon: Activity, capability: 'screen.records', permissions: ['module.records.access'] },
  { key: '/app/progress', label: 'Tiến triển', icon: TrendingUp, capability: 'screen.progress', permissions: ['module.progress.access'] },
  { key: '/app/care', label: 'Chăm sóc sau khám', icon: Heart, capability: 'screen.care', permissions: ['module.care.access'] },
];

const MORE: PatientNavItem[] = [
  { key: '/app/journey', label: 'Tiến trình khám bệnh', icon: MapPinned, capability: 'screen.journey', permissions: ['module.journey.access'] },
  { key: '/app/profile', label: 'Hồ sơ cá nhân', icon: User, capability: 'screen.profile' },
  { key: '/app/support', label: 'Hỗ trợ', icon: MessageCircle, capability: 'screen.support', permissions: ['module.support.access'] },
  { key: '/app/settings', label: 'Cài đặt', icon: Settings, capability: 'screen.settings', permissions: ['module.settings.access'] },
];

/** Số mục chính nằm trên thanh tab điện thoại, phần còn lại vào "Thêm". */
const MOBILE_TABS = 4;

const PATIENT_THEME = {
  token: {
    colorPrimary: '#1e5e9e',
    colorInfo: '#2878c8',
    colorLink: '#1e5e9e',
    colorBgLayout: '#ffffff',
    colorBorderSecondary: '#e5e7eb',
    borderRadius: 4,
    borderRadiusLG: 4,
    borderRadiusSM: 3,
    controlHeight: 40,
  },
  components: {
    Card: { borderRadiusLG: 10 },
    Tabs: { inkBarColor: '#1e5e9e', itemSelectedColor: '#1e5e9e', itemHoverColor: '#123c66' },
    Steps: { colorPrimary: '#1e5e9e' },
  },
};

/** Khung giao diện riêng cho bệnh nhân: điều hướng trên (máy tính) / tab dưới (điện thoại). */
export default function PatientShell() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const contentRef = useRef<HTMLElement>(null);
  const screens = Grid.useBreakpoint();
  // Dưới 1200px không đủ chỗ cho menu trên cùng một hàng với logo
  const isMobile = screens.xl === false;
  const [moreOpen, setMoreOpen] = useState(false);
  const visible = useNavVisibility();

  const main = MAIN.filter(visible);
  const more = MORE.filter(visible);
  const sheet = [...main.slice(MOBILE_TABS), ...more];
  const isActive = (key: string) => pathname === key || pathname.startsWith(`${key}/`);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, left: 0 });
  }, [pathname]);

  const go = (key: string) => {
    setMoreOpen(false);
    nav(key);
  };

  const brand = (
    <button type="button" className="patient-brand" onClick={() => go('/app/dashboard')}>
      <AppLogo size={38} />
      <span>
        <strong>DermaHealth</strong>
        <small>Chăm sóc da toàn diện</small>
      </span>
    </button>
  );

  const alertButton = (
    <Button danger icon={<TriangleAlert size={14} />} onClick={() => go('/app/care')}>
      Báo tình trạng bất thường
    </Button>
  );

  return (
    <ConfigProvider theme={PATIENT_THEME}>
      <div className="patient-shell">
        <TopHeader
          start={
            <div className="patient-bar">
              {brand}
              {!isMobile && (
                <>
                  <nav className="patient-nav" aria-label="Điều hướng chính">
                    <div className="patient-nav__items">
                      {main.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className="patient-nav__link"
                          aria-current={isActive(item.key) ? 'page' : undefined}
                          onClick={() => go(item.key)}
                        >
                          <item.icon size={16} /> {item.label}
                        </button>
                      ))}
                      {more.length > 0 && (
                        <Dropdown
                          trigger={['click']}
                          menu={{
                            selectedKeys: more.filter((i) => isActive(i.key)).map((i) => i.key),
                            items: more.map((i) => ({ key: i.key, label: i.label, icon: <i.icon size={15} /> })),
                            onClick: ({ key }) => go(key),
                          }}
                        >
                          <button
                            type="button"
                            className="patient-nav__link"
                            aria-current={more.some((i) => isActive(i.key)) ? 'page' : undefined}
                          >
                            Thêm <ChevronDown size={14} />
                          </button>
                        </Dropdown>
                      )}
                    </div>
                  </nav>
                  <Tooltip title="Báo tình trạng bất thường">
                    <Button
                      danger
                      className="patient-bar__alert"
                      aria-label="Báo tình trạng bất thường"
                      icon={<TriangleAlert size={15} />}
                      onClick={() => go('/app/care')}
                    >
                      <span className="patient-bar__alert-text">Báo bất thường</span>
                    </Button>
                  </Tooltip>
                </>
              )}
            </div>
          }
        />

        <main ref={contentRef} className="app-content patient-content">
          <div className="patient-content__inner">
            <Suspense fallback={<ContentLoadingFallback />}>
              <Outlet />
            </Suspense>
          </div>
        </main>

        {isMobile && (
          <nav className="patient-tabs" aria-label="Điều hướng chính">
            {main.slice(0, MOBILE_TABS).map((item) => (
              <button
                key={item.key}
                type="button"
                aria-current={isActive(item.key) ? 'page' : undefined}
                onClick={() => go(item.key)}
              >
                <item.icon size={20} />
                <span>{item.short ?? item.label}</span>
              </button>
            ))}
            <button
              type="button"
              aria-current={sheet.some((i) => isActive(i.key)) ? 'page' : undefined}
              onClick={() => setMoreOpen(true)}
            >
              <LayoutGrid size={20} />
              <span>Thêm</span>
            </button>
          </nav>
        )}

        <Drawer
          placement="bottom"
          title="Tất cả chức năng"
          open={isMobile && moreOpen}
          onClose={() => setMoreOpen(false)}
          height="auto"
        >
          <div className="patient-sheet">
            {sheet.map((item) => (
              <button key={item.key} type="button" onClick={() => go(item.key)}>
                <item.icon size={22} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          {alertButton}
        </Drawer>
      </div>
    </ConfigProvider>
  );
}
