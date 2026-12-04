import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Badge, Button, Checkbox, Descriptions, Empty, Modal, Select, Spin, Tag, Typography } from 'antd';
import ChatThread from '../../../components/chat/ChatThread';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { inboxArrivals } from '../../../components/chat/logic';
import { playNewMessageSound } from '../../../components/chat/sound';
import SoundToggle from '../../../components/chat/SoundToggle';
import { getConversation, type ConversationStatus } from '../../../api/chat';
import {
  claimConversation,
  closeConversation,
  listInbox,
  listTransferTargets,
  reopenConversation,
  transferConversation,
  type InboxDetail,
  type InboxItem,
} from './api';
import './inbox.css';

const { Title, Text } = Typography;

const STATUS: Record<ConversationStatus, { label: string; color: string }> = {
  open: { label: 'Mới', color: 'blue' },
  waiting_staff: { label: 'Chờ trả lời', color: 'orange' },
  waiting_patient: { label: 'Chờ bệnh nhân', color: 'default' },
  closed: { label: 'Đã đóng', color: 'default' },
};
const FILTERS: Array<{ value: ConversationStatus | undefined; label: string }> = [
  { value: undefined, label: 'Tất cả' },
  ...(Object.keys(STATUS) as ConversationStatus[]).map((value) => ({ value, label: STATUS[value].label })),
];
const GENDER: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác', unknown: 'Chưa rõ' };

export default function InboxPage() {
  const { message } = App.useApp();
  const [status, setStatus] = useState<ConversationStatus | undefined>();
  const [unread, setUnread] = useState(false);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [older, setOlder] = useState<InboxItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<InboxDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<Array<{ id: string; displayName: string }> | null>(null);
  const [target, setTarget] = useState<string>();
  const poller = useRef<Poller | null>(null);
  const paged = useRef(false);
  const selectedRef = useRef(selected);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    let active = true;
    paged.current = false;
    let since: string | null = null;
    const created = createPoller(
      async () => {
        const page = await listInbox({ status, unread });
        if (!active) return;
        setItems(page.items);
        const arrivals = inboxArrivals(page.items, since, selectedRef.current);
        since = arrivals.since;
        if (arrivals.ring) playNewMessageSound();
        // Keep the "load more" position once the user has gone further.
        if (!paged.current) setCursor(page.nextCursor);
        setLoaded(true);
      },
      { environment: browserEnvironment, intervalMs: 10_000, onFatal: (error) => active && setFatal((error as Error).message) },
    );
    poller.current = created;
    return () => {
      active = false;
      created.stop();
    };
  }, [status, unread]);

  const refreshDetail = useCallback(() => {
    const id = selectedRef.current;
    if (!id) return;
    void getConversation<InboxDetail>(id)
      .then((next) => selectedRef.current === id && setDetail(next))
      .catch(() => selectedRef.current === id && setDetail(null));
  }, []);

  useEffect(refreshDetail, [selected, refreshDetail]);

  const changeFilter = (apply: () => void) => {
    apply();
    setOlder([]);
    setCursor(null);
    setLoaded(false);
  };

  const loadMore = async () => {
    if (!cursor) return;
    try {
      const page = await listInbox({ status, unread, cursor });
      paged.current = true;
      setOlder((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch (error) {
      void message.error((error as Error).message);
    }
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      void message.error((error as Error).message);
    } finally {
      setBusy(false);
      refreshDetail();
      poller.current?.poke();
    }
  };

  const openTransfer = (id: string) =>
    run(async () => {
      setTarget(undefined);
      setTargets(await listTransferTargets(id));
    });

  if (fatal) return <Alert type="error" showIcon message="Không mở được hộp thư" description={fatal} />;

  const matching = [...items, ...older.filter((old) => !items.some((item) => item.id === old.id))];
  const current = detail && detail.id === selected ? detail : null;
  // The open conversation never vanishes from the list, even once a reply moves it out of the filter.
  const list =
    current && !matching.some((item) => item.id === current.id) ? [current, ...matching] : matching;

  return (
    <div className="inbox">
      <section className="inbox__list" aria-label="Danh sách hội thoại">
        <Title level={4} style={{ margin: 0 }}>Hộp thư bệnh nhân</Title>
        <SoundToggle />
        {/* Every choice stays in sight, so a filter that hides conversations is obvious. */}
        <div className="inbox__filters" role="group" aria-label="Lọc theo trạng thái">
          {FILTERS.map((filter) => (
            <Button
              key={filter.label}
              size="small"
              type={status === filter.value ? 'primary' : 'default'}
              aria-pressed={status === filter.value}
              onClick={() => status !== filter.value && changeFilter(() => setStatus(filter.value))}
            >
              {filter.label}
            </Button>
          ))}
        </div>
        <Checkbox checked={unread} onChange={(event) => changeFilter(() => setUnread(event.target.checked))}>
          Chỉ tin chưa đọc
        </Checkbox>
        <div className="inbox__items">
          {!loaded && <Spin />}
          {loaded && list.length === 0 && (
            <Empty description={status || unread ? 'Không có hội thoại khớp bộ lọc' : 'Không có hội thoại'}>
              {(status || unread) && (
                <Button
                  onClick={() =>
                    changeFilter(() => {
                      setStatus(undefined);
                      setUnread(false);
                    })
                  }
                >
                  Xem tất cả
                </Button>
              )}
            </Empty>
          )}
          {list.map((item) => (
            <button
              key={item.id}
              type="button"
              className="inbox__item"
              aria-current={item.id === selected ? 'true' : undefined}
              onClick={() => setSelected(item.id)}
            >
              <span>
                <Text strong>{item.patient.name}</Text>
                {item.id !== selected && <Badge count={item.unreadCount} />}
              </span>
              <span>
                <Tag color={STATUS[item.status].color}>{STATUS[item.status].label}</Tag>
                <Text type="secondary">{new Date(item.lastMessageAt).toLocaleDateString('vi-VN')}</Text>
              </span>
              <Text type="secondary">{item.assignedStaff?.name ?? 'Chưa ai nhận'}</Text>
            </button>
          ))}
          {cursor && <Button onClick={() => void loadMore()}>Tải thêm</Button>}
        </div>
      </section>

      <section className="inbox__thread" aria-label="Nội dung hội thoại">
        {!selected && <Empty description="Chọn một hội thoại" />}
        {selected && (
          <>
            {current && (
              <div className="inbox__actions">
                {!current.assignedStaff && (
                  <Button type="primary" loading={busy} onClick={() => void run(() => claimConversation(current.id))}>
                    Nhận hội thoại
                  </Button>
                )}
                {current.canManage && (
                  <>
                    <Button disabled={busy} onClick={() => void openTransfer(current.id)}>Chuyển người phụ trách</Button>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          current.status === 'closed' ? reopenConversation(current.id) : closeConversation(current.id),
                        )
                      }
                    >
                      {current.status === 'closed' ? 'Mở lại' : 'Đóng hội thoại'}
                    </Button>
                  </>
                )}
              </div>
            )}
            <ChatThread
              key={selected}
              conversationId={selected}
              side="staff"
              onMeta={refreshDetail}
              composerBlock={(live) => {
                if (!current) return 'Đang tải hội thoại…';
                if (!current.assignedToMe) return 'Nhận hội thoại (hoặc được chuyển cho bạn) để trả lời.';
                return (live ?? current.status) === 'closed' ? 'Hội thoại đã đóng. Mở lại để trả lời.' : undefined;
              }}
              empty={<Empty description="Chưa có tin nhắn" />}
            />
          </>
        )}
      </section>

      <aside className="inbox__patient" aria-label="Thông tin bệnh nhân">
        {current && (
          <Descriptions title="Bệnh nhân" column={1} size="small">
            <Descriptions.Item label="Họ tên">{current.patient.name}</Descriptions.Item>
            <Descriptions.Item label="Mã">{current.patient.code}</Descriptions.Item>
            <Descriptions.Item label="Ngày sinh">{new Date(current.patient.dob).toLocaleDateString('vi-VN')}</Descriptions.Item>
            <Descriptions.Item label="Giới tính">{GENDER[current.patient.gender] ?? current.patient.gender}</Descriptions.Item>
            <Descriptions.Item label="Phòng khám">{current.clinic.name}</Descriptions.Item>
          </Descriptions>
        )}
      </aside>

      <Modal
        title="Chuyển người phụ trách"
        open={targets !== null}
        okText="Chuyển"
        cancelText="Hủy"
        okButtonProps={{ disabled: !target, loading: busy }}
        onCancel={() => setTargets(null)}
        onOk={() =>
          void run(async () => {
            await transferConversation(selected!, target!);
            setTargets(null);
          })
        }
      >
        <Select
          style={{ width: '100%' }}
          placeholder="Chọn nhân viên"
          value={target}
          onChange={setTarget}
          options={(targets ?? []).map((user) => ({ value: user.id, label: user.displayName }))}
        />
      </Modal>
    </div>
  );
}
