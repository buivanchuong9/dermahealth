import { Badge } from 'antd';
import { MessagesSquare, CalendarClock } from 'lucide-react';
import { appointmentRepository, userRepository } from '../../../domain/repositories';
import { useStore } from '../../../state/useStore';
import { useAppState } from '../../../state/useAppState';
import type { Appointment } from '../../../domain/core/entities';
import type { ConversationSummary } from '../../../api/chat';
import { isExpired, useNow } from '../../../components/appointments/expiry';

const STATUS: Record<Appointment['status'], string> = {
  pending: 'Chờ duyệt',
  rejected: 'Bị từ chối',
  upcoming: 'Sắp tới',
  done: 'Đã khám',
  cancelled: 'Đã huỷ',
  missed: 'Lỡ hẹn',
};

/** Cột trái: mỗi lịch khám là một cuộc trò chuyện. */
export default function AppointmentList({
  conversations,
  activeId,
  activeAppointmentId,
  hidden,
  onPick,
  onShared,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  activeAppointmentId: string | null;
  /** Lịch mà bệnh nhân đã xoá cuộc trò chuyện. */
  hidden: readonly string[];
  onPick: (appointment: Appointment) => void;
  onShared: (conversation: ConversationSummary) => void;
}) {
  const { currentPatient } = useAppState();
  const users = useStore(userRepository);
  const now = useNow();
  const appointments = useStore(appointmentRepository)
    .filter((item) => item.patientId === currentPatient?.id)
    // Phòng khám nhắn lại thì hội thoại có trở lại, nên dòng lịch hiện lại.
    .filter((item) => !hidden.includes(item.id) || conversations.some((c) => c.appointment?.id === item.id))
    .sort((a, b) => Date.parse(b.startAt ?? '') - Date.parse(a.startAt ?? ''));
  // Hội thoại không gắn lịch: tin nhắn chung có từ trước, vẫn phải mở lại được.
  const shared = conversations.filter((item) => !item.appointment);

  return (
    <nav className="messages-list" aria-label="Cuộc trò chuyện theo lịch khám">
      {shared.map((item) => (
        <button key={item.id} type="button" aria-current={!activeAppointmentId && activeId === item.id} onClick={() => onShared(item)}>
          <MessagesSquare size={20} />
          <span>
            <strong>Trao đổi chung</strong>
            <small>{item.clinic.name}</small>
          </span>
          <Badge count={item.unreadCount} />
        </button>
      ))}
      {appointments.map((appointment) => {
        const conversation = conversations.find((item) => item.appointment?.id === appointment.id);
        const staff = conversation?.assignedStaff?.name ?? users.find((user) => user.id === appointment.doctorId)?.name;
        return (
          <button key={appointment.id} type="button" aria-current={activeAppointmentId === appointment.id} onClick={() => onPick(appointment)}>
            <CalendarClock size={20} />
            <span>
              <strong>{appointment.date} · {appointment.time}</strong>
              <small>{[appointment.status === 'upcoming' && isExpired(appointment, now) ? 'Hết hạn' : STATUS[appointment.status], appointment.department].filter(Boolean).join(' · ')}</small>
              {staff && <small>{staff}</small>}
              {conversation?.lastMessagePreview && <small>{conversation.lastMessagePreview}</small>}
            </span>
            <Badge count={conversation?.unreadCount ?? 0} />
          </button>
        );
      })}
    </nav>
  );
}
