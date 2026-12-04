import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Empty, Spin, Typography } from 'antd';
import ChatThread from '../../../components/chat/ChatThread';
import { formatWorkingHours } from '../../../components/chat/logic';
import SoundToggle from '../../../components/chat/SoundToggle';
import { getConversation, type ConversationDetail } from '../../../api/chat';
import { listChatClinics, listMyConversations, startConversation } from './api';
import './messages.css';

const { Title, Text } = Typography;

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'start'; clinics: Array<{ organizationId: string; name: string }> }
  | { kind: 'chat'; id: string };

export default function MessagesPage() {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [mine] = await listMyConversations();
      setView(mine ? { kind: 'chat', id: mine.id } : { kind: 'start', clinics: await listChatClinics() });
    } catch (error) {
      setView({ kind: 'error', message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load; state is set after await
    void load();
  }, [load]);

  const id = view.kind === 'chat' ? view.id : null;
  const refreshDetail = useCallback(() => {
    if (id) void getConversation(id).then(setDetail).catch(() => undefined);
  }, [id]);

  useEffect(refreshDetail, [refreshDetail]);

  const start = async (organizationId: string) => {
    setStarting(true);
    try {
      const created = await startConversation(organizationId);
      setView({ kind: 'chat', id: created.id });
    } catch (error) {
      setView({ kind: 'error', message: (error as Error).message });
    } finally {
      setStarting(false);
    }
  };

  const emergency = (
    <Alert
      type="warning"
      showIcon
      message={
        <>
          <strong>Không dùng cho trường hợp khẩn cấp.</strong> Nếu khó thở, sưng mặt hoặc môi, nổi ban lan nhanh,
          sốt cao: <a href="tel:115">gọi cấp cứu 115</a> hoặc đến cơ sở y tế gần nhất.
        </>
      }
    />
  );

  return (
    <div className="messages-page">
      <Title level={3} style={{ margin: 0 }}>Tin nhắn với phòng khám</Title>
      <SoundToggle />
      {view.kind === 'chat' && detail && (
        <Card size="small">
          <Text strong>{detail.assignedStaff?.name ?? 'Chưa có bác sĩ tiếp nhận'}</Text>
          <Text type="secondary"> · {detail.clinic.name}</Text>
          <br />
          <Text type="secondary">
            Giờ làm việc: {detail.workingHours.length ? formatWorkingHours(detail.workingHours) : 'chưa có thông tin'}
          </Text>
          <br />
          <Text type="secondary">
            {detail.expectedResponseHours
              ? `Thời gian phản hồi dự kiến: trong ${detail.expectedResponseHours} giờ.`
              : 'Phòng khám chưa công bố thời gian phản hồi.'}
          </Text>
        </Card>
      )}
      {emergency}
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
        <ChatThread
          key={view.id}
          conversationId={view.id}
          side="patient"
          onMeta={refreshDetail}
          empty={<Empty description="Hãy mô tả tình trạng da và gửi kèm ảnh để bác sĩ nắm rõ hơn." />}
        />
      )}
    </div>
  );
}
