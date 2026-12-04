import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Avatar, Button, Descriptions, Empty, Spin, Tabs } from 'antd';
import { X } from 'lucide-react';
import ChatImage from '../../../components/chat/ChatImage';
import FileCard from '../../../components/chat/FileCard';
import { listMessages, loadAttachment, type ChatMessage } from '../../../api/chat';
import type { InboxDetail } from './api';

const GENDER: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác', unknown: 'Chưa rõ' };

/** Every message of the conversation, read page by page, to gather what was shared. */
async function allMessages(id: string) {
  const items: ChatMessage[] = [];
  let after = 0;
  for (;;) {
    const page = await listMessages(id, after);
    items.push(...page.items);
    const last = page.items.at(-1)?.seq;
    if (!page.hasMore || last === undefined || last <= after) return items;
    after = last;
  }
}

/** Patient profile and shared attachments. Mount with `key={detail.id}`. */
export default function PatientPanel({ detail, onClose }: { detail: InboxDetail; onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { patient } = detail;

  useEffect(() => {
    let active = true;
    allMessages(detail.id)
      .then((items) => active && setMessages(items))
      .catch((reason: Error) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [detail.id]);

  const attachments = [...(messages ?? [])].reverse().flatMap((message) => message.attachments);
  const images = attachments.filter((file) => file.kind !== 'document');
  const documents = attachments.filter((file) => file.kind === 'document');
  const shared = (count: number, content: React.ReactNode) => {
    if (error) return <Alert type="error" message={error} />;
    if (!messages) return <Spin />;
    return count ? content : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có" />;
  };

  return (
    <aside className="inbox__patient" aria-label="Thông tin bệnh nhân">
      <div className="inbox__patient-title">
        <strong>Thông tin bệnh nhân</strong>
        <Button type="text" aria-label="Đóng" icon={<X size={18} />} onClick={onClose} />
      </div>
      <div className="inbox__patient-name">
        <Avatar size={80} src={patient.avatarUrl}>{patient.name.trim().split(' ').pop()?.[0]}</Avatar>
        <strong>{patient.name}</strong>
      </div>
      <Descriptions column={1} size="small">
        <Descriptions.Item label="Mã">{patient.code}</Descriptions.Item>
        <Descriptions.Item label="Ngày sinh">{new Date(patient.dob).toLocaleDateString('vi-VN')}</Descriptions.Item>
        <Descriptions.Item label="Giới tính">{GENDER[patient.gender] ?? patient.gender}</Descriptions.Item>
        <Descriptions.Item label="Phòng khám">{detail.clinic.name}</Descriptions.Item>
      </Descriptions>
      {/* The route itself checks the records permission. */}
      <Link to={`/app/patients/${encodeURIComponent(patient.id)}/clinical-workspace`}>
        <Button block>Mở hồ sơ bệnh án</Button>
      </Link>
      <Tabs
        items={[
          {
            key: 'images',
            label: `Ảnh (${images.length})`,
            children: shared(
              images.length,
              <div className="inbox__media">
                {images.map((file) => <ChatImage key={file.id} id={file.id} alt="Ảnh đã gửi" />)}
              </div>,
            ),
          },
          {
            key: 'files',
            label: `Tệp (${documents.length})`,
            children: shared(
              documents.length,
              <div className="inbox__files">
                {documents.map((file) => (
                  <FileCard key={file.id} name={file.name ?? 'tai-lieu'} size={file.size} load={() => loadAttachment(file.id, false)} />
                ))}
              </div>,
            ),
          },
        ]}
      />
    </aside>
  );
}
