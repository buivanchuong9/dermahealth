import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, App, Button, Empty, Popconfirm, Spin, Typography } from 'antd';
import { Trash2 } from 'lucide-react';
import ChatThread from '../../../components/chat/ChatThread';
import StaffHeader from './StaffHeader';
import AppointmentList from './AppointmentList';
import { deleteConversation, getConversation, type ConversationDetail, type ConversationSummary } from '../../../api/chat';
import { listChatClinics, listMyConversations, startConversation } from './api';
import type { Appointment } from '../../../domain/core/entities';
import { appointmentRepository } from '../../../domain/repositories';
import { useStore } from '../../../state/useStore';
import { isExpired, useNow } from '../../../components/appointments/expiry';
import './messages.css';

const { Title } = Typography;

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'start'; clinics: Array<{ organizationId: string; name: string }> }
  | {
      kind: 'chat';
      id: string;
      appointmentId: string | null;
      /** Đã chọn một lịch nhưng server trả về hội thoại chung. */
      unsupported?: boolean;
    };

export default function MessagesPage() {
  const { message: toast } = App.useApp();
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [starting, setStarting] = useState(false);
  const appointments = useStore(appointmentRepository);
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const mine = await listMyConversations();
      setConversations(mine);
      const [first] = mine;
      setView(
        first
          ? { kind: 'chat', id: first.id, appointmentId: first.appointment?.id ?? null }
          : { kind: 'start', clinics: await listChatClinics() },
      );
    } catch (error) {
      setView({ kind: 'error', message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load; state is set after await
    void load();
  }, [load]);

  const refreshList = () => void listMyConversations().then(setConversations).catch(() => undefined);

  const id = view.kind === 'chat' ? view.id : null;
  const refreshDetail = useCallback(() => {
    if (id) void getConversation(id).then(setDetail).catch(() => undefined);
  }, [id]);

  useEffect(refreshDetail, [refreshDetail]);

  const start = async (organizationId: string, appointmentId?: string) => {
    setStarting(true);
    try {
      const created = await startConversation(organizationId, appointmentId);
      const linked = created.appointment?.id ?? null;
      setView({
        kind: 'chat',
        id: created.id,
        appointmentId: appointmentId ?? linked,
        unsupported: !!appointmentId && linked !== appointmentId,
      });
      refreshList();
    } catch (error) {
      // Đang xem một cuộc trò chuyện thì giữ nguyên, chỉ báo lỗi.
      if (view.kind === 'chat') void toast.error((error as Error).message);
      else setView({ kind: 'error', message: (error as Error).message });
    } finally {
      setStarting(false);
    }
  };

  const removeConversation = async (conversationId: string) => {
    try {
      await deleteConversation(conversationId);
      setView({ kind: 'loading' });
      await load();
    } catch (error) {
      void toast.error(`Chưa xoá được cuộc trò chuyện: ${(error as Error).message}`);
    }
  };

  const pick = (appointment: Appointment) => {
    if (starting) return;
    const existing = conversations.find((item) => item.appointment?.id === appointment.id);
    if (existing) setView({ kind: 'chat', id: existing.id, appointmentId: appointment.id });
    else if (isExpired(appointment, now)) void toast.info('Lịch khám đã hết hạn, không thể bắt đầu trò chuyện.');
    else if (appointment.organizationId) void start(appointment.organizationId, appointment.id);
  };

  // Thông tin người phụ trách của cuộc trò chuyện trước không được hiện sang cuộc đang mở.
  const current = detail?.id === id ? detail : null;

  // Chỉ khoá khung chat riêng của lịch. Hội thoại chung (server chưa tách theo lịch) vẫn nhắn được.
  const linked = view.kind === 'chat' && !view.unsupported ? appointments.find((item) => item.id === view.appointmentId) : undefined;
  const expired = !!linked && isExpired(linked, now);

  return (
    <div className="messages-page">
      {view.kind !== 'chat' && <Title level={3} style={{ margin: 0 }}>Tin nhắn với phòng khám</Title>}
      {view.kind === 'loading' && <Spin />}
      {view.kind === 'error' && (
        <Alert type="error" showIcon message={view.message} action={<Button onClick={() => void load()}>Thử lại</Button>} />
      )}
      {view.kind === 'start' &&
        (view.clinics.length ? (
          view.clinics.map((clinic) => (
            <Button key={clinic.organizationId} type="primary" loading={starting} onClick={() => void start(clinic.organizationId)}>
              Bắt đầu trao đổi với {clinic.name}
            </Button>
          ))
        ) : (
          <Empty description="Bạn có thể nhắn tin sau khi có lịch hẹn hoặc lượt khám tại phòng khám.">
            <Link to="/app/appointments">Đến trang lịch hẹn</Link>
          </Empty>
        ))}
      {view.kind === 'chat' && (
        <div className="messages-split">
          <AppointmentList
            conversations={conversations}
            activeId={view.id}
            activeAppointmentId={view.appointmentId}
            onPick={pick}
            onShared={(item) => setView({ kind: 'chat', id: item.id, appointmentId: null })}
          />
          <div className="messages-main">
            {view.unsupported && (
              <Alert
                type="warning"
                showIcon
                message="Chưa tách được tin nhắn theo lịch khám. Bạn đang xem cuộc trao đổi chung với phòng khám."
              />
            )}
            <Popconfirm
              title="Xoá cuộc trò chuyện này?"
              description="Chỉ xoá ở phía bạn. Phòng khám vẫn còn cuộc trò chuyện này."
              okText="Xoá"
              cancelText="Huỷ"
              okButtonProps={{ danger: true }}
              onConfirm={() => removeConversation(view.id)}
            >
              <Button danger type="text" size="small" icon={<Trash2 size={15} />} style={{ alignSelf: 'flex-end' }}>
                Xoá cuộc trò chuyện
              </Button>
            </Popconfirm>
            <ChatThread
              key={view.id}
              conversationId={view.id}
              side="patient"
              composerBlock={() => (expired ? 'Lịch khám đã hết hạn, bạn không thể nhắn thêm trong cuộc trò chuyện này.' : undefined)}
              onMeta={() => {
                refreshDetail();
                refreshList();
              }}
              header={(online) => current && <StaffHeader detail={current} online={online} />}
              empty={<Empty description="Hãy mô tả tình trạng da và gửi kèm ảnh để bác sĩ nắm rõ hơn." />}
            />
          </div>
        </div>
      )}
    </div>
  );
}
