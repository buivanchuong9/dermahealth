import { App, Badge, Dropdown } from 'antd';
import { MessagesSquare, CalendarClock, MoreVertical, Trash2 } from 'lucide-react';
import { appointmentRepository, userRepository } from '../../../domain/repositories';
import { useStore } from '../../../state/useStore';
import { useAppState } from '../../../state/useAppState';
import type { Appointment } from '../../../domain/core/entities';
import type { ConversationSummary } from '../../../api/chat';
import { isExpired, useNow } from '../../../components/appointments/expiry';

const STATUS: Record<Appointment['status'], string> = {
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
  onDelete,
}: {
  /** conversation vắng mặt: dòng lịch chưa có hội thoại, chỉ ẩn khỏi danh sách. */
  onDelete: (conversation: ConversationSummary | undefined, appointmentId: string) => Promise<void> | void;
  conversations: ConversationSummary[];
  activeId: string | null;
  activeAppointmentId: string | null;
  /** Lịch mà bệnh nhân đã xoá cuộc trò chuyện. */
  hidden: readonly string[];
  onPick: (appointment: Appointment) => void;
  onShared: (conversation: ConversationSummary) => void;
}) {
  const { currentPatient } = useAppState();
  const { modal } = App.useApp();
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
          <div key={appointment.id} className="messages-list__row">
            <button type="button" aria-current={activeAppointmentId === appointment.id} onClick={() => onPick(appointment)}>
              <CalendarClock size={20} />
              <span>
                <strong>{appointment.date} · {appointment.time}</strong>
                <small>{[appointment.status === 'upcoming' && isExpired(appointment, now) ? 'Hết hạn' : STATUS[appointment.status], appointment.department].filter(Boolean).join(' · ')}</small>
                {staff && <small>{staff}</small>}
                {conversation?.lastMessagePreview && <small>{conversation.lastMessagePreview}</small>}
              </span>
              <Badge count={conversation?.unreadCount ?? 0} />
            </button>
            {
              // Xoá được cả khi cuộc trò chuyện bị khoá (lịch huỷ/hết hạn) hoặc chưa mở.
              <Dropdown
                trigger={['click']}
                placement="bottomRight"
                menu={{
                  items: [
                    {
                      key: 'delete',
                      danger: true,
                      icon: <Trash2 size={15} />,
                      label: conversation ? 'Xoá cuộc trò chuyện' : 'Xoá khỏi danh sách',
                      onClick: () =>
                        modal.confirm({
                          title: conversation ? 'Xoá cuộc trò chuyện này?' : 'Xoá dòng này khỏi danh sách?',
                          content: 'Cuộc trò chuyện và dòng lịch này sẽ biến khỏi danh sách tin nhắn của bạn. Phòng khám vẫn còn, lịch khám không bị huỷ.',
                          okText: 'Xoá',
                          cancelText: 'Huỷ',
                          okButtonProps: { danger: true },
                          onOk: () => onDelete(conversation, appointment.id),
                        }),
                    },
                  ],
                }}
              >
                <button type="button" className="messages-list__more" aria-label="Tuỳ chọn cuộc trò chuyện">
                  <MoreVertical size={16} />
                </button>
              </Dropdown>
            }
          </div>
        );
      })}
    </nav>
  );
}
