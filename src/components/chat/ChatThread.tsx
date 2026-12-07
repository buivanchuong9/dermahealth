import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, App, Avatar, Button, Dropdown, Spin } from 'antd';
import { Images, MoreVertical, Trash2 } from 'lucide-react';
import SharedMediaDrawer from './SharedMediaDrawer';
import MessageActions from './MessageActions';
import { shatter } from './shatter';
import ChatImage from './ChatImage';
import FileCard from './FileCard';
import { getConversation, loadAttachment, type ConversationDetail } from '../../api/chat';
import Composer from './Composer';
import PinnedBar from './PinnedBar';
import { jumpTo } from './jumpTo';
import { useConversation } from './useConversation';
import { listPractitioners, type Practitioner } from '../../api/clinical';
import type { ChatMessage, ConversationStatus } from '../../api/chat';
import './chat.css';

const time = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

const author = (message: ChatMessage) =>
  message.mine
    ? 'Bạn'
    : message.senderRole === 'patient'
      ? 'Bệnh nhân'
      : (message.senderName ?? 'Nhân viên phòng khám');

/** Message list and composer. Mount with `key={conversationId}`. */
export default function ChatThread({
  conversationId,
  side,
  composerBlock,
  onMeta,
  empty,
  header,
  patient,
  onDeleteConversation,
  deleteDescription,
}: {
  /** Có thì hiện nút ba chấm với mục "Xoá cuộc trò chuyện". */
  onDeleteConversation?: () => void;
  deleteDescription?: string;
  conversationId: string;
  side: 'patient' | 'staff';
  composerBlock?: (status: ConversationStatus | undefined) => string | undefined;
  /** Called when the status or assignee seen by polling changes. */
  onMeta?: () => void;
  empty?: ReactNode;
  /** Replaces the presence line; receives whether the other side is online. */
  header?: (peerOnline: boolean | undefined) => ReactNode;
  /** Phía nhân viên: bệnh nhân của hội thoại, để hiện ảnh cạnh tin của họ. */
  patient?: { name: string; avatarUrl?: string | null };
}) {
  const chat = useConversation(conversationId, side);
  const { message: toast, modal } = App.useApp();
  const [mediaOpen, setMediaOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  useEffect(() => {
    // Không tải được thì chỉ hiện chữ cái đầu, không chặn việc nhắn tin.
    void listPractitioners().then(setPractitioners).catch(() => undefined);
  }, []);
  // Y tá và nhân viên không có trong danh sách bác sĩ, ảnh của họ đi kèm người phụ trách hội thoại.
  const [assigned, setAssigned] = useState<ConversationDetail['assignedStaff']>(null);
  const assignedId = chat.meta?.assignedStaffId;
  useEffect(() => {
    void getConversation(conversationId).then((detail) => setAssigned(detail.assignedStaff)).catch(() => undefined);
  }, [conversationId, assignedId]);
  // Tin nhắn chỉ có tên người gửi, không có id: trùng tên thì không lấy ảnh để khỏi gắn nhầm người.
  const avatarOf = (message: ChatMessage) => {
    if (message.senderRole === 'patient') return patient?.avatarUrl ?? undefined;
    const same = practitioners.filter((item) => item.name === message.senderName);
    if (same.length > 1) return undefined;
    const fromAssigned = assigned?.name === message.senderName ? assigned?.avatarUrl : undefined;
    return same[0]?.avatarUrl ?? fromAssigned ?? undefined;
  };
  const peer = side === 'patient' ? 'Phòng khám' : 'Bệnh nhân';
  // Only the newest of my messages carries "seen", as in other chat apps.
  const lastMine = [...chat.messages].reverse().find((message) => message.mine)?.seq;
  const receipt = (seq: number) => {
    const read = chat.meta?.peerReadSeq;
    if (read === undefined || seq !== lastMine) return ' · Đã gửi';
    return seq <= read ? ' · Đã xem' : ' · Đã gửi, chưa xem';
  };
  const end = useRef<HTMLDivElement>(null);
  const count = chat.messages.length + chat.outbox.length;
  const lastSeq = chat.messages.at(-1)?.seq;
  const firstSeq = chat.messages[0]?.seq;
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ height: number; top: number } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadOlder = async () => {
    setLoadingOlder(true);
    try {
      return await chat.loadOlder(() => {
        const box = list.current;
        if (box) anchor.current = { height: box.scrollHeight, top: box.scrollTop };
      });
    } catch (error) {
      void toast.error((error as Error).message);
      return undefined;
    } finally {
      setLoadingOlder(false);
    }
  };
  // A quoted or pinned message may be further back than what is loaded.
  const jump = async (seq: number) => {
    let oldest = firstSeq ?? Number.MAX_SAFE_INTEGER;
    while (oldest > seq) {
      const next = await loadOlder();
      if (next === undefined || next >= oldest) break;
      oldest = next;
    }
    // After the newly loaded rows have been painted.
    window.setTimeout(() => jumpTo(seq), 50);
  };
  // Older messages go in above: keep what the reader was looking at in place.
  useLayoutEffect(() => {
    const box = list.current;
    if (box && anchor.current) box.scrollTop = anchor.current.top + box.scrollHeight - anchor.current.height;
    anchor.current = null;
  }, [firstSeq]);
  const metaKey = chat.meta ? `${chat.meta.status}:${chat.meta.assignedStaffId}` : '';
  const metaRef = useRef(onMeta);

  useEffect(() => {
    metaRef.current = onMeta;
  }, [onMeta]);

  useEffect(() => {
    if (metaKey) metaRef.current?.();
  }, [metaKey]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lastSeq, chat.outbox.length]);

  const blocked = composerBlock?.(chat.meta?.status);
  const preview = (body: string, images: number) => body.slice(0, 80) || (images ? 'Tệp đính kèm' : 'Tin nhắn');
  const react = (id: string, emoji: string | null) =>
    void chat.react(id, emoji).catch((error: Error) => void toast.error(error.message));

  const remove = (message: ChatMessage) =>
    void chat
      .remove(message.id, async () => {
        const bubble = document.querySelector<HTMLElement>(`.chat-messages [data-seq="${message.seq}"]`);
        if (bubble) await shatter(bubble);
      })
      .catch((error: Error) => void toast.error(`Chưa xoá được tin nhắn: ${error.message}`));

  const pin = (id: string, value: boolean) =>
    void chat.pin(id, value).catch((error: Error) => void toast.error(error.message));

  if (chat.fatal) {
    return <Alert type="error" showIcon message="Không thể tiếp tục xem hội thoại này" description={chat.fatal} />;
  }

  return (
    <div className="chat-thread">
      {chat.offline && <Alert type="warning" banner message="Mất kết nối, đang thử lại…" />}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          {header ? header(chat.meta?.peerOnline) : chat.meta?.peerOnline !== undefined && (
            <div className={chat.meta.peerOnline ? 'chat-presence chat-presence--on' : 'chat-presence'}>
              {chat.meta.peerOnline ? `${peer} đang trực tuyến` : `${peer} đang ngoại tuyến`}
            </div>
          )}
        </div>
        <Dropdown
          trigger={['click']}
          placement="bottomRight"
          menu={{
            items: [
              { key: 'media', icon: <Images size={15} />, label: 'Xem ảnh và tệp đã gửi', onClick: () => setMediaOpen(true) },
              ...(onDeleteConversation
                ? [
                    { type: 'divider' as const },
                    {
                      key: 'delete',
                      danger: true,
                      icon: <Trash2 size={15} />,
                      label: 'Xoá cuộc trò chuyện',
                      onClick: () =>
                        modal.confirm({
                          title: 'Xoá cuộc trò chuyện này?',
                          content: deleteDescription,
                          okText: 'Xoá',
                          cancelText: 'Huỷ',
                          okButtonProps: { danger: true },
                          onOk: onDeleteConversation,
                        }),
                    },
                  ]
                : []),
            ],
          }}
        >
          <Button type="text" aria-label="Tuỳ chọn cuộc trò chuyện" icon={<MoreVertical size={18} />} />
        </Dropdown>
      </div>
      <SharedMediaDrawer open={mediaOpen} onClose={() => setMediaOpen(false)} messages={chat.messages} />
      <PinnedBar
        items={(chat.pinned ?? []).map((item) => ({ id: item.id, seq: item.seq, text: preview(item.excerpt, item.attachmentCount) }))}
        onUnpin={(id) => pin(id, false)}
        onJump={(seq) => void jump(seq)}
      />
      <div
        ref={list}
        className="chat-messages"
        role="log"
        aria-label="Tin nhắn"
        onScroll={(event) => {
          if (chat.hasOlder && !loadingOlder && event.currentTarget.scrollTop < 400) void loadOlder();
        }}
      >
        {!chat.loaded && <Spin />}
        {chat.hasOlder && (
          // Also the way in when one page is too short to scroll.
          <Button type="link" size="small" loading={loadingOlder} onClick={() => void loadOlder()}>
            Xem tin cũ hơn
          </Button>
        )}
        {chat.loaded && count === 0 && empty}
        {chat.messages.map((message) => (
          <div key={message.seq} className={message.mine ? 'chat-row chat-row--mine' : 'chat-row'}>
            {!message.mine && (
              <Avatar className="chat-row__avatar" size={40} src={avatarOf(message)} alt="">
                {((message.senderRole === 'patient' && patient?.name) || author(message)).trim().split(' ').pop()?.[0]}
              </Avatar>
            )}
            <div data-seq={message.seq} className={message.mine ? 'chat-bubble chat-bubble--mine' : 'chat-bubble'}>
              <strong data-role={message.senderRole}>{author(message)}</strong>
              {message.replyTo && (
                <blockquote className="chat-quote" onClick={() => void jump(message.replyTo!.seq)}>
                  <b data-role={message.replyTo.senderRole}>{message.replyTo.senderRole === 'patient' ? 'Bệnh nhân' : (message.replyTo.senderName ?? 'Nhân viên phòng khám')}</b>
                  {preview(message.replyTo.excerpt, message.replyTo.attachmentCount)}
                </blockquote>
              )}
              {message.attachments.map((file, index) =>
                file.kind === 'document' ? (
                  <FileCard key={file.id} name={file.name ?? 'tai-lieu'} size={file.size} load={() => loadAttachment(file.id, false)} />
                ) : (
                  <ChatImage key={file.id} id={file.id} alt={`Ảnh ${index + 1} do ${author(message)} gửi lúc ${time(message.createdAt)}`} />
                ),
              )}
              {message.attachmentCount > message.attachments.length && (
                <em>{message.attachmentCount - message.attachments.length} tệp đã hết thời hạn lưu trữ</em>
              )}
              {/* Plain text: React escapes it; never render this as HTML. */}
              {message.body && <p>{message.body}</p>}
              <time dateTime={message.createdAt}>{time(message.createdAt)}{message.mine && receipt(message.seq)}</time>
              {chat.reactions && (
                <div className="chat-bubble__footer">
                  {chat.reactions
                    .filter((item) => item.messageId === message.id)
                    .map((item) => (
                      <button
                        key={item.emoji}
                        type="button"
                        className="chat-reaction"
                        aria-pressed={item.mine}
                        onClick={() => react(message.id, item.mine ? null : item.emoji)}
                      >
                        {item.emoji} {item.count}
                      </button>
                    ))}
                  <MessageActions
                  onDelete={message.mine ? () => remove(message) : undefined}
                    current={chat.reactions.find((item) => item.mine && item.messageId === message.id)?.emoji}
                    onReply={blocked ? undefined : () => setReplyTo(message)}
                    onReact={(emoji) => react(message.id, emoji)}
                    pinned={chat.pinned?.some((item) => item.id === message.id)}
                    onPin={chat.pinned && (() => pin(message.id, !chat.pinned?.some((item) => item.id === message.id)))}
                  />
                </div>
              )}
            </div>
          </div>
        ))}
        {chat.outbox.map((item) => (
          <div key={item.clientMessageId} className="chat-bubble chat-bubble--mine chat-bubble--pending">
            {item.attachmentIds.length > 0 && <em>{item.attachmentIds.length} tệp đính kèm</em>}
            {item.body && <p>{item.body}</p>}
            {item.state === 'sending' ? (
              <span role="status">Đang gửi…</span>
            ) : (
              <span role="alert" className="chat-error">
                Gửi thất bại: {item.error}{' '}
                <Button size="small" onClick={() => void chat.retry(item)}>Thử lại</Button>{' '}
                <Button size="small" type="text" onClick={() => chat.dismiss(item.clientMessageId)}>Bỏ</Button>
              </span>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="chat-typing" role="status">{chat.typing ? `${peer} đang soạn tin…` : ''}</div>
      <Composer
        conversationId={conversationId}
        disabled={blocked}
        replyingTo={replyTo ? `Trả lời ${author(replyTo)}: ${preview(replyTo.body, replyTo.attachmentCount)}` : undefined}
        onCancelReply={() => setReplyTo(null)}
        onSend={(body, attachmentIds) => {
          chat.send(body, attachmentIds, replyTo?.id);
          setReplyTo(null);
        }}
      />
    </div>
  );
}
