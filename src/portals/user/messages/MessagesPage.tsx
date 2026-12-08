import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, App, Button, Empty, Spin, Typography } from 'antd';
import ChatThread from '../../../components/chat/ChatThread';
import StaffHeader from './StaffHeader';
import AppointmentList from './AppointmentList';
import { deleteConversation, getConversation, type ConversationDetail, type ConversationSummary } from '../../../api/chat';
import { listChatClinics, listMyConversations, startConversation } from './api';
import type { Appointment } from '../../../domain/core/entities';
import { appointmentRepository } from '../../../domain/repositories';
import { useStore } from '../../../state/useStore';
import { useAppState } from '../../../state/useAppState';
import { isExpired, useNow } from '../../../components/appointments/expiry';
import ChatCallButton from '../../../pages/call/ChatCallButton';
import MeetingEntryButton from '../../../pages/meeting/MeetingEntryButton';
import './messages.css';

const { Title } = Typography;

const hiddenKey = (patientId?: string) => `dermahealth:chat:hidden:${patientId}`;
function readHidden(patientId?: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(hiddenKey(patientId)) ?? '[]') as string[];
  } catch {
    return [];
  }
}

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
  const { currentPatient } = useAppState();
  const [hidden, setHidden] = useState(() => readHidden(currentPatient?.id));

  // Nút "Liên hệ bác sĩ" ở lịch hẹn mở trang này kèm ?appointmentId=.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('appointmentId');

  const load = useCallback(async () => {
    try {
      const mine = await listMyConversations();
      setConversations(mine);
      if (requested) {
        const existing = mine.find((item) => item.appointment?.id === requested);
        if (existing) {
          setView({ kind: 'chat', id: existing.id, appointmentId: requested });
          return;
        }
        const appointment = appointmentRepository.getAll().find((item) => item.id === requested);
        if (appointment?.organizationId && appointment.status !== 'cancelled' && !isExpired(appointment, Date.now())) {
          const created = await startConversation(appointment.organizationId, requested);
          setView({
            kind: 'chat',
            id: created.id,
            appointmentId: requested,
            unsupported: created.appointment?.id !== requested,
          });
          setConversations(await listMyConversations());
          return;
        }
        void toast.info('Không mở được cuộc trò chuyện mới cho lịch khám này.');
      }
      const [first] = mine;
      setView(
        first
          ? { kind: 'chat', id: first.id, appointmentId: first.appointment?.id ?? null }
          : { kind: 'start', clinics: await listChatClinics() },
      );
    } catch (error) {
      setView({ kind: 'error', message: (error as Error).message });
    }
  }, [requested, toast]);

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

  /** Dòng lịch chưa có hội thoại: không có gì để xoá trên server, chỉ ẩn dòng khỏi danh sách. */
  const hideAppointment = (appointmentId: string) => {
    const next = [...hidden, appointmentId];
    setHidden(next);
    try {
      localStorage.setItem(hiddenKey(currentPatient?.id), JSON.stringify(next));
    } catch {
      // không lưu được thì chỉ ẩn trong phiên này
    }
  };

  const removeConversation = async (conversationId: string, listedAppointmentId?: string) => {
    try {
      await deleteConversation(conversationId);
      const appointmentId = listedAppointmentId ?? (view.kind === 'chat' ? view.appointmentId : null);
      // Server chưa tách theo lịch thì thứ vừa xoá là hội thoại chung, không ẩn lịch nào.
      if (appointmentId && (listedAppointmentId || (view.kind === 'chat' && !view.unsupported))) {
        const next = [...hidden, appointmentId];
        setHidden(next);
        try {
          localStorage.setItem(hiddenKey(currentPatient?.id), JSON.stringify(next));
        } catch {
          // không lưu được thì chỉ ẩn trong phiên này
        }
      }
      // Xoá một dòng khác với dòng đang mở: giữ nguyên khung chat, chỉ làm mới danh sách.
      if (view.kind === 'chat' && conversationId !== view.id) {
        refreshList();
        return;
      }
      setView({ kind: 'loading' });
      // Còn ?appointmentId= thì tải lại sẽ tạo lại hội thoại vừa xoá; bỏ tham số, effect tự tải lại.
      if (requested) setSearchParams({}, { replace: true });
      else await load();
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
  const cancelled = linked?.status === 'cancelled';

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
            hidden={hidden}
            onDelete={(conversation, appointmentId) =>
              conversation ? removeConversation(conversation.id, appointmentId) : hideAppointment(appointmentId)
            }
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
            <ChatThread
              key={view.id}
              conversationId={view.id}
              side="patient"
              onDeleteConversation={() => removeConversation(view.id)}
              deleteDescription="Cuộc trò chuyện và dòng lịch này sẽ biến khỏi danh sách tin nhắn của bạn. Phòng khám vẫn còn, lịch khám không bị huỷ."
              composerBlock={() => {
                if (cancelled) return 'Lịch khám đã huỷ, bạn không thể nhắn thêm trong cuộc trò chuyện này.';
                return expired ? 'Lịch khám đã hết hạn, bạn không thể nhắn thêm trong cuộc trò chuyện này.' : undefined;
              }}
              onMeta={() => {
                refreshDetail();
                refreshList();
              }}
              header={(online) =>
                current && (
                  <div className="messages-header">
                    <StaffHeader detail={current} online={online} />
                    {view.appointmentId && !view.unsupported ? (
                      <MeetingEntryButton
                        appointmentId={view.appointmentId}
                        compact
                        fallback={<ChatCallButton key={view.id} kind="conversation" id={view.id} />}
                      />
                    ) : (
                      <ChatCallButton key={view.id} kind="conversation" id={view.id} />
                    )}
                  </div>
                )
              }
              empty={<Empty description="Hãy mô tả tình trạng da và gửi kèm ảnh để bác sĩ nắm rõ hơn." />}
            />
          </div>
        </div>
      )}
    </div>
  );
}
