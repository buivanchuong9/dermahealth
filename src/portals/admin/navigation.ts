import { Activity, Calendar, Clock, Cpu, Heart, Home, Inbox, KeyRound, FlaskConical, ListChecks, MapPinned, MessageCircle, MonitorPlay, Package, Pill, ScanLine, ShoppingBag, Settings, Stethoscope, User, UserPlus, Workflow } from 'lucide-react';
import { getUnreadCount } from '../../api/chat';
import { getGroupsUnread } from './groups/api';
import type { PortalNavigation } from '../../shared/navigation';

export const navigation: PortalNavigation = {
  main: [
    { key: '/app/dashboard', label: 'Tổng quan', icon: Home, capability: 'screen.dashboard', permissions: ['module.dashboard.view'] },
    { key: '/app/appointments', label: 'Lịch hẹn', icon: Calendar, capability: 'screen.appointments', permissions: ['module.appointments.access'] },
    { key: '/app/inbox', label: 'Hộp thư bệnh nhân', icon: Inbox, capability: 'screen.inbox', unread: getUnreadCount },
    { key: '/app/groups', label: 'Nhóm nội bộ', icon: Inbox, capability: 'screen.groups', unread: getGroupsUnread },
  {
    key: 'group:exam', label: 'Khám bệnh', icon: Stethoscope,
    children: [
      { key: '/app/visits/scan', label: 'Quét QR phiếu khám', icon: ScanLine, capability: 'screen.visits' },
      { key: '/app/visits', label: 'Lượt khám trong ngày', icon: ListChecks, capability: 'screen.visits' },
      { key: '/app/journey', label: 'Tiến trình khám bệnh', icon: MapPinned, capability: 'screen.journey', permissions: ['module.journey.access'] },
      { key: '/app/ai-analysis', label: 'Phân tích da bằng AI', icon: Cpu, capability: 'screen.ai-analysis', permissions: ['module.ai_analysis.access'] },
      { key: '/app/patients', label: 'Danh sách bệnh nhân', icon: User, capability: 'screen.patients' },
      { key: '/app/doctor-review', label: 'Xem xét & Chẩn đoán', icon: Stethoscope, capability: 'screen.doctor-review', permissions: ['module.doctor_review.access'] },
    ],
  },
  { key: '/app/lab', label: 'Phòng xét nghiệm', icon: FlaskConical, capability: 'screen.lab' },
  { key: '/app/pharmacy', label: 'Phiếu khám & gợi ý', icon: Pill, capability: 'screen.pharmacy' },
  { key: '/app/pharmacy/orders', label: 'Đơn đặt online', icon: ShoppingBag, capability: 'screen.pharmacy' },
  { key: '/app/pharmacy/products', label: 'Sản phẩm & quầy thuốc', icon: Package, capability: 'screen.pharmacy' },
  {
    key: 'group:treatment', label: 'Điều trị', icon: Activity,
    children: [
      { key: '/app/records', label: 'Bệnh án trọn đời', icon: Activity, capability: 'screen.records', permissions: ['module.records.access'] },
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
      { key: '/app/clinic-rooms', label: 'Phòng khám & ca trực', icon: MapPinned, capability: 'screen.clinic-rooms' },
      { key: '/app/practitioner-schedule', label: 'Lịch làm việc bác sĩ', icon: Clock, capability: 'screen.practitioner-schedule', permissions: ['module.practitioner_schedule.access'] },
    ],
  },
  {
    key: 'group:administration', label: 'Quản trị hệ thống', icon: KeyRound,
    children: [
      { key: '/app/staff', label: 'Quản lý nhân sự', icon: UserPlus, capability: 'screen.staff', permissions: ['module.staff.access'] },
      { key: '/app/system-load', label: 'Tải hệ thống', icon: Activity, capability: 'screen.system-load' },
      { key: '/app/owner', label: 'Owner Control Center', icon: KeyRound, capability: 'screen.owner', permissions: ['module.owner.access'] },
    ],
  },
  ],
  bottom: [
    { key: '/app/support', label: 'Hỗ trợ', icon: MessageCircle, capability: 'screen.support', permissions: ['module.support.access'] },
    { key: '/app/settings', label: 'Cài đặt', icon: Settings, capability: 'screen.settings', permissions: ['module.settings.access'] },
  ],
};
