import { Activity, Calendar, Cpu, Heart, Home, Hospital, MapPinned, MessageCircle, MessagesSquare, Settings, ShoppingBag, TrendingUp, User } from 'lucide-react';
import { getUnreadCount } from '../../api/chat';
import type { PortalNavigation } from '../../shared/navigation';

/** main: thanh điều hướng trên; bottom: mục "Thêm". */
export const navigation: PortalNavigation = {
  main: [
    { key: '/app/dashboard', label: 'Trang chủ', icon: Home, capability: 'screen.dashboard', permissions: ['module.dashboard.view'] },
    { key: '/app/clinic', label: 'Phòng khám', icon: Hospital },
    { key: '/app/ai-analysis', label: 'Soi da bằng AI', short: 'Soi da', icon: Cpu, capability: 'screen.ai-analysis', permissions: ['module.ai_analysis.access'] },
    { key: '/app/appointments', label: 'Lịch hẹn', icon: Calendar, capability: 'screen.appointments', permissions: ['module.appointments.access'] },
    { key: '/app/messages', label: 'Tin nhắn', icon: MessagesSquare, capability: 'screen.messages', unread: getUnreadCount },
    { key: '/app/store', label: 'Cửa hàng', icon: ShoppingBag, capability: 'screen.store' },
    { key: '/app/records', label: 'Hồ sơ trọn đời', short: 'Hồ sơ', icon: Activity, capability: 'screen.records', permissions: ['module.records.access'] },
    { key: '/app/progress', label: 'Tiến triển', icon: TrendingUp, capability: 'screen.progress', permissions: ['module.progress.access'] },
    { key: '/app/care', label: 'Chăm sóc sau khám', icon: Heart, capability: 'screen.care', permissions: ['module.care.access'] },
],
  bottom: [
    { key: '/app/journey', label: 'Tiến trình khám bệnh', icon: MapPinned, capability: 'screen.journey', permissions: ['module.journey.access'] },
    { key: '/app/profile', label: 'Hồ sơ cá nhân', icon: User, capability: 'screen.profile' },
    { key: '/app/support', label: 'Hỗ trợ', icon: MessageCircle, capability: 'screen.support', permissions: ['module.support.access'] },
    { key: '/app/settings', label: 'Cài đặt', icon: Settings, capability: 'screen.settings', permissions: ['module.settings.access'] },
],
};
