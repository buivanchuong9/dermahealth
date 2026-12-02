import { Activity, Calendar, Cpu, Heart, Home, MapPinned, MessageCircle, Settings, Stethoscope, TrendingUp } from 'lucide-react';
import type { PortalNavigation } from '../../shared/navigation';

export const navigation: PortalNavigation = {
  main: [
    { key: '/app/dashboard', label: 'Tổng quan', icon: Home, capability: 'screen.dashboard', permissions: ['module.dashboard.view'] },
    { key: '/app/appointments', label: 'Lịch hẹn', icon: Calendar, capability: 'screen.appointments', permissions: ['module.appointments.access'] },
  {
    key: 'group:exam', label: 'Khám bệnh', icon: Stethoscope,
    children: [
      { key: '/app/journey', label: 'Tiến trình khám bệnh', icon: MapPinned, capability: 'screen.journey', permissions: ['module.journey.access'] },
      { key: '/app/ai-analysis', label: 'Phân tích da bằng AI', icon: Cpu, capability: 'screen.ai-analysis' },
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
  ],
  bottom: [
    { key: '/app/support', label: 'Hỗ trợ', icon: MessageCircle, capability: 'screen.support', permissions: ['module.support.access'] },
    { key: '/app/settings', label: 'Cài đặt', icon: Settings, capability: 'screen.settings', permissions: ['module.settings.access'] },
  ],
};
