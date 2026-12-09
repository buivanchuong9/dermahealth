import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, App, Avatar, Badge, Button, Dropdown, Empty, Modal, Popconfirm, Select, Spin, Switch, Tag, Typography } from 'antd';
import ChatThread from '../../../components/chat/ChatThread';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { inboxArrivals } from '../../../components/chat/logic';
import { playNewMessageSound } from '../../../components/chat/sound';
import PatientPanel from './PatientPanel';
import MeetingEntryButton from '../../../pages/meeting/MeetingEntryButton';
import ChatCallButton from '../../../pages/call/ChatCallButton';
import { ArrowLeft, ChevronDown, Info, Trash2 } from 'lucide-react';
import { deleteConversation, getConversation, type ConversationStatus } from '../../../api/chat';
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
const initial = (name: string) => name.trim().split(' ').pop()?.[0];

export default function InboxPage() {
  const { message } = App.useApp();
  const [status, setStatus] = useState<ConversationStatus | undefined>();
  const [unread, setUnread] = useState(false);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [older, setOlder] = useState<InboxItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  // A notice opens its conversation through ?open=.
  const [params] = useSearchParams();
  const open = params.get('open');
  const [selected, setSelected] = useState<string | null>(open);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setSelected(open);
  }
  const [detail, setDetail] = useState<InboxDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<Array<{ id: string; displayName: string }> | null>(null);
  const [target, setTarget] = useState<string>();
  const [infoOpen, setInfoOpen] = useState(false);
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
    <div className={['inbox', selected && 'inbox--chat', infoOpen && current && 'inbox--info'].filter(Boolean).join(' ')}>
      <section className="inbox__list" aria-label="Danh sách hội thoại">
        <div className="inbox__title">
          <Title level={4} style={{ margin: 0 }}>Hộp thư</Title>
          {/* The button names the active filter, so a filtered list is still obvious. */}
          <Dropdown
            trigger={['click']}
            menu={{
              selectable: true,
              selectedKeys: [status ?? 'all'],
              items: FILTERS.map((filter) => ({ key: filter.value ?? 'all', label: filter.label })),
              onClick: ({ key }) => {
                const next = FILTERS.find((filter) => (filter.value ?? 'all') === key)?.value;
                if (next !== status) changeFilter(() => setStatus(next));
              },
            }}
          >
            <Button size="small" type={status ? 'primary' : 'default'}>
              {FILTERS.find((filter) => filter.value === status)?.label} <ChevronDown size={14} />
            </Button>
          </Dropdown>
          <label>
            Chưa đọc <Switch size="small" checked={unread} onChange={(checked) => changeFilter(() => setUnread(checked))} />
          </label>
        </div>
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
              <Avatar size={44} src={item.patient.avatarUrl}>{initial(item.patient.name)}</Avatar>
              <span className="inbox__summary">
                <span>
                  <Text strong ellipsis>{item.patient.name}</Text>
                  <Text type="secondary">{new Date(item.lastMessageAt).toLocaleDateString('vi-VN')}</Text>
                </span>
                <span>
                  <Text type="secondary" ellipsis>{item.assignedStaff?.name ?? 'Chưa ai nhận'}</Text>
                  {item.id !== selected && <Badge count={item.unreadCount} />}
                </span>
                <span>
                  <Tag color={STATUS[item.status].color}>{STATUS[item.status].label}</Tag>
                </span>
              </span>
            </button>
          ))}
          {cursor && <Button onClick={() => void loadMore()}>Tải thêm</Button>}
        </div>
      </section>

      <section className="inbox__thread" aria-label="Nội dung hội thoại">
        {!selected && <Empty description="Chọn một hội thoại" />}
        {selected && (
          <>
            <ChatThread
              key={selected}
              conversationId={selected}
              side="staff"
              patient={current?.patient}
              onMeta={refreshDetail}
              header={(online) => (
                <header className="inbox__header">
                  <Button className="inbox__back" type="text" aria-label="Quay lại danh sách" icon={<ArrowLeft size={18} />} onClick={() => setSelected(null)} />
                  {current && (
                    <>
                      <button type="button" className="inbox__who" aria-expanded={infoOpen} onClick={() => setInfoOpen((value) => !value)}>
                        <Avatar size={40} src={current.patient.avatarUrl}>{initial(current.patient.name)}</Avatar>
                        <span>
                          <strong>{current.patient.name}</strong>
                          {online !== undefined && (
                            <span className={online ? 'chat-presence chat-presence--on' : 'chat-presence'}>
                              {online ? 'Đang trực tuyến' : 'Đang ngoại tuyến'}
                            </span>
                          )}
                        </span>
                      </button>
                      <div className="inbox__actions">
                        {(() => {
                          // Re-asked when who is in charge or the status changes.
                          const chatCall = (
                            <ChatCallButton
                              key={`${current.id}:${current.assignedStaff?.id}:${current.status}`}
                              kind="conversation"
                              id={current.id}
                            />
                          );
                          return current.appointment ? (
                            <MeetingEntryButton appointmentId={current.appointment.id} compact fallback={chatCall} />
                          ) : (
                            chatCall
                          );
                        })()}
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
                        {current.canManage && (
                          <Popconfirm
                            title="Xoá cuộc trò chuyện này?"
                            description="Chỉ xoá ở phía phòng khám. Bệnh nhân vẫn còn cuộc trò chuyện này."
                            okText="Xoá"
                            cancelText="Huỷ"
                            okButtonProps={{ danger: true }}
                            onConfirm={() =>
                              run(async () => {
                                await deleteConversation(current.id);
                                setSelected(null);
                                setDetail(null);
                                setItems((list) => list.filter((item) => item.id !== current.id));
                                setOlder((list) => list.filter((item) => item.id !== current.id));
                              })
                            }
                          >
                            <Button danger type="text" disabled={busy} aria-label="Xoá cuộc trò chuyện" title="Xoá cuộc trò chuyện" icon={<Trash2 size={18} />} />
                          </Popconfirm>
                        )}
                        <Button type="text" aria-label="Thông tin bệnh nhân" icon={<Info size={18} />} onClick={() => setInfoOpen((value) => !value)} />
                      </div>
                    </>
                  )}
                </header>
              )}
              composerBlock={(live) => {
                if (!current) return 'Đang tải hội thoại…';
                if ((live ?? current.status) === 'closed') return 'Hội thoại đã đóng. Mở lại để trả lời.';
                // Chỉ người phụ trách được trả lời; người khác phải nhận hoặc được chuyển giao trước.
                if (!current.assignedStaff) return 'Bấm "Nhận hội thoại" để trả lời.';
                return current.assignedToMe ? undefined : `Chỉ ${current.assignedStaff.name} được trả lời hội thoại này.`;
              }}
              empty={<Empty description="Chưa có tin nhắn" />}
            />
          </>
        )}
      </section>

      {infoOpen && current && <PatientPanel key={current.id} detail={current} onClose={() => setInfoOpen(false)} />}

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
