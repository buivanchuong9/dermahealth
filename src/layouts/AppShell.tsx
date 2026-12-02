import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Layout, Drawer, Grid, Alert } from 'antd';
import { useAppState } from '../state/useAppState';
import Sidebar, { SidebarContent } from './Sidebar';
import TopHeader from './TopHeader';
import PatientShell from './PatientShell';
import { ContentLoadingFallback } from './RouteFallback';

export default function AppShell() {
  const location = useLocation();
  const { currentUser, role } = useAppState();
  const contentRef = useRef<HTMLElement>(null);
  // `screens.lg` is `undefined` until the first `matchMedia` measurement
  // resolves; comparing with `=== false` (rather than `!screens.lg`) means
  // we default to the desktop layout during that first tick instead of
  // flashing the mobile drawer-hidden sidebar on a desktop viewport.
  const screens = Grid.useBreakpoint();
  const isMobile = screens.lg === false;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  if (role === 'patient') return <PatientShell />;

  return (
    <Layout className="app-shell">
      {isMobile ? (
        <Drawer
          placement="left"
          width={260}
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          closable={false}
          styles={{ body: { padding: 0 }, content: { background: '#0f2f4d' } }}
        >
          <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
        </Drawer>
      ) : (
        <Sidebar />
      )}
      <Layout className="app-shell__main">
        <TopHeader onOpenMobileNav={isMobile ? () => setMobileNavOpen(true) : undefined} />
        {currentUser?.demoFullAccess && (
          <Alert banner type="warning" message="CHẾ ĐỘ DEMO: tài khoản này đang có toàn quyền, kể cả ghi dữ liệu lâm sàng. Mọi thao tác ghi đều được ghi nhật ký." />
        )}
        <Layout.Content ref={contentRef} className="app-content">
          <Suspense fallback={<ContentLoadingFallback />}>
            <Outlet />
          </Suspense>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
