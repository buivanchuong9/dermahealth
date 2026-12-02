import { StrictMode, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConfigProvider, App as AntApp, type ThemeConfig } from 'antd';
import viVN from 'antd/locale/vi_VN';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '../styles/main.scss';
import { AppErrorBoundary } from '../layouts/AppErrorBoundary';
import { FullPageLoadingFallback } from '../layouts/RouteFallback';
import { GlobalErrorListener } from '../components/feedback/GlobalErrorListener';
import { GlobalEmpty } from '../components/feedback/ProfessionalEmpty';
import { BUILD_PORTAL } from '../security/buildPortal';
import { purgeLegacySensitiveStorage } from '../security/purgeLegacySensitiveStorage';
import { portalsAgree } from './portalAgreement';

interface PortalApp {
  marker: string;
  theme: ThemeConfig;
  routes: ReactNode;
}

export function mountPortal({ marker, theme, routes }: PortalApp): void {
  purgeLegacySensitiveStorage();
  const root = createRoot(document.getElementById('root')!);
  const stamped = document.querySelector('meta[name="app-portal"]')?.getAttribute('content');

  // The code and the page it was served with must be the same portal, or nothing starts.
  if (!portalsAgree(BUILD_PORTAL, stamped, marker)) {
    root.render(
      <p role="alert" style={{ padding: 24 }}>
        Lỗi triển khai: bản ứng dụng không khớp với trang đang phục vụ. Vui lòng báo quản trị hệ thống.
      </p>,
    );
    return;
  }
  document.documentElement.dataset.portalMarker = marker;

  root.render(
    <StrictMode>
      <ConfigProvider theme={theme} locale={viVN} renderEmpty={(name) => <GlobalEmpty componentName={name} />}>
        <AntApp>
          <GlobalErrorListener />
          <AppErrorBoundary>
            <BrowserRouter>
              <Suspense fallback={<FullPageLoadingFallback />}>{routes}</Suspense>
            </BrowserRouter>
          </AppErrorBoundary>
        </AntApp>
      </ConfigProvider>
    </StrictMode>,
  );
}
