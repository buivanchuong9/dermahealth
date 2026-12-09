import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, App, Badge, Button, Empty, Input, Modal, Select, Spin, Typography } from 'antd';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { acceptInvitation, createGroup, getOverview, leaveGroup, type Overview } from './api';
import GroupAvatar from './GroupAvatar';
import GroupThread from './GroupThread';
import { usePrefIds } from './prefs';
import { BellOff, Pin } from 'lucide-react';
import '../../../components/chat/chat.css';
import './groups.css';

const { Title, Text } = Typography;

export default function GroupsPage() {
  const { message: toast } = App.useApp();
  const [data, setData] = useState<Overview | null>(null);
  const [fatal, setFatal] = useState('');
  // A notice opens its conversation through ?open=.
  const [params] = useSearchParams();
  const open = params.get('open');
  const [selected, setSelected] = useState<string | null>(open);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setSelected(open);
  }
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [clinic, setClinic] = useState<string>();
  const poller = useRef<Poller | null>(null);
  const onTop = usePrefIds('pinned');
  const muted = usePrefIds('muted');

  useEffect(() => {
    let active = true;
    const created = createPoller(
      async () => {
        const next = await getOverview();
        if (active) setData(next);
      },
      {
        environment: browserEnvironment,
        intervalMs: 10_000,
        onFatal: (error) => active && setFatal((error as Error).message),
      },
    );
    poller.current = created;
    return () => {
      active = false;
      created.stop();
    };
  }, []);

  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      void toast.error((error as Error).message);
    }
    poller.current?.poke();
  };

  if (fatal) return <Alert type="error" showIcon message="Không mở được nhóm nội bộ" description={fatal} />;
  if (!data) return <Spin />;

  const organizationId = clinic ?? data.clinics[0]?.id;

  return (
    <div className="groups">
      <section className="groups__list" aria-label="Danh sách nhóm">
        <Title level={4} style={{ margin: 0 }}>Nhóm nội bộ</Title>
        <Button type="primary" onClick={() => setCreating(true)}>Tạo nhóm</Button>
        {data.invitations.map((item) => (
          <Alert
            key={item.groupId}
            type="info"
            message={`${item.invitedBy ?? 'Đồng nghiệp'} mời bạn vào "${item.name}"`}
            description={
              <>
                <Button size="small" type="primary" onClick={() => void run(async () => { await acceptInvitation(item.groupId); setSelected(item.groupId); })}>
                  Chấp nhận
                </Button>{' '}
                <Button size="small" onClick={() => void run(() => leaveGroup(item.groupId))}>Từ chối</Button>
              </>
            }
          />
        ))}
        {data.groups.length === 0 && <Empty description="Chưa có nhóm" />}
        {/* Nhóm đã ghim lên đầu, còn lại giữ thứ tự của server. */}
        {[...data.groups].sort((a, b) => Number(onTop.has(b.id)) - Number(onTop.has(a.id))).map((group) => (
          <button
            key={group.id}
            type="button"
            className="groups__item"
            aria-current={group.id === selected ? 'true' : undefined}
            onClick={() => setSelected(group.id)}
          >
            <GroupAvatar name={group.name} src={group.avatarUrl} direct={group.direct} />
            <Text strong>{group.name}</Text>
            <span>
              {onTop.has(group.id) && <Pin size={12} aria-label="Đã ghim" />}{' '}
              {muted.has(group.id) && <BellOff size={12} aria-label="Đã tắt âm" />}{' '}
              {group.mentioned && group.id !== selected && <Text type="warning">@ bạn </Text>}
              {group.id !== selected && <Badge count={group.unreadCount} />}
            </span>
          </button>
        ))}
      </section>
      <section className="groups__thread" aria-label="Nội dung nhóm">
        {selected ? (
          <GroupThread
            key={selected}
            groupId={selected}
            onOpenDirect={(id) => {
              setSelected(id);
              poller.current?.poke();
            }}
            onLeft={() => {
              setSelected(null);
              poller.current?.poke();
            }}
          />
        ) : (
          <Empty description="Chọn một nhóm" />
        )}
      </section>
      <Modal
        title="Tạo nhóm nội bộ"
        open={creating}
        okText="Tạo"
        cancelText="Hủy"
        okButtonProps={{ disabled: !name.trim() || !organizationId }}
        onCancel={() => setCreating(false)}
        onOk={() =>
          void run(async () => {
            const group = await createGroup(organizationId!, name.trim());
            setCreating(false);
            setName('');
            setSelected(group.id);
          })
        }
      >
        <Input placeholder="Tên nhóm" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        {data.clinics.length > 1 && (
          <Select
            style={{ width: '100%', marginTop: 8 }}
            aria-label="Phòng khám"
            value={organizationId}
            onChange={setClinic}
            options={data.clinics.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))}
          />
        )}
      </Modal>
    </div>
  );
}
