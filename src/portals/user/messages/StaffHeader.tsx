import { useEffect, useState } from 'react';
import { Avatar, Button, Descriptions, Typography } from 'antd';
import { X } from 'lucide-react';
import { formatWorkingHours } from '../../../components/chat/logic';
import { listPractitioners, type Practitioner } from '../../../api/clinical';
import type { ConversationDetail } from '../../../api/chat';

const initial = (name: string) => name.trim().split(' ').pop()?.[0];

/** Who the patient is talking to: avatar and name; the profile opens on click. */
export default function StaffHeader({ detail, online }: { detail: ConversationDetail; online?: boolean }) {
  const [open, setOpen] = useState(false);
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  const staff = detail.assignedStaff;
  const name = staff?.name ?? detail.clinic.name;
  // Matched by id only: two staff members can share a name.
  const profile = practitioners.find((item) => item.id === staff?.id);

  const avatar = staff?.avatarUrl ?? profile?.avatarUrl;

  useEffect(() => {
    if (open) void listPractitioners().then(setPractitioners).catch(() => undefined);
  }, [open]);

  return (
    <>
      <button type="button" className="messages-staff" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={`Xem thông tin ${name}`}>
        <Avatar size={40} src={avatar}>{initial(name)}</Avatar>
        <span>
          <strong>{name}</strong>
          {online !== undefined && (
            <span className={online ? 'chat-presence chat-presence--on' : 'chat-presence'}>
              {online ? 'Đang trực tuyến' : 'Đang ngoại tuyến'}
            </span>
          )}
        </span>
      </button>
      {/* Docked beside the chat, not over it; messages.css slides it in. */}
      <aside className={open ? 'messages-info messages-info--open' : 'messages-info'} aria-label="Thông tin người phụ trách">
        <div className="messages-info__title">
          <strong>Thông tin người phụ trách</strong>
          <Button type="text" aria-label="Đóng" icon={<X size={18} />} onClick={() => setOpen(false)} />
        </div>
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <Avatar size={72} src={avatar}>{initial(name)}</Avatar>
          <Typography.Title level={4}>{staff?.name ?? 'Chưa có người tiếp nhận'}</Typography.Title>
        </div>
        <Descriptions column={1} size="small">
          <Descriptions.Item label="Phòng khám">{detail.clinic.name}</Descriptions.Item>
          {profile?.specialty && <Descriptions.Item label="Chuyên khoa">{profile.specialty}</Descriptions.Item>}
          {profile?.department && <Descriptions.Item label="Khoa">{profile.department}</Descriptions.Item>}
          <Descriptions.Item label="Giờ làm việc">
            {detail.workingHours.length ? formatWorkingHours(detail.workingHours) : 'Chưa có thông tin'}
          </Descriptions.Item>
          <Descriptions.Item label="Thời gian phản hồi">
            {detail.expectedResponseHours ? `Trong ${detail.expectedResponseHours} giờ` : 'Chưa công bố'}
          </Descriptions.Item>
        </Descriptions>
      </aside>
    </>
  );
}
