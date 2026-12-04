import { useEffect, useRef, type ReactNode } from 'react';
import { Alert, Button, Spin } from 'antd';
import ChatImage from './ChatImage';
import Composer from './Composer';
import { useConversation } from './useConversation';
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
}: {
  conversationId: string;
  side: 'patient' | 'staff';
  composerBlock?: (status: ConversationStatus | undefined) => string | undefined;
  /** Called when the status or assignee seen by polling changes. */
  onMeta?: () => void;
  empty?: ReactNode;
}) {
  const chat = useConversation(conversationId, side);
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
  }, [count]);

  if (chat.fatal) {
    return <Alert type="error" showIcon message="Không thể tiếp tục xem hội thoại này" description={chat.fatal} />;
  }

  return (
    <div className="chat-thread">
      {chat.offline && <Alert type="warning" banner message="Mất kết nối, đang thử lại…" />}
      {chat.meta?.peerOnline !== undefined && (
        <div className={chat.meta.peerOnline ? 'chat-presence chat-presence--on' : 'chat-presence'}>
          {chat.meta.peerOnline ? `${peer} đang trực tuyến` : `${peer} đang ngoại tuyến`}
        </div>
      )}
      <div className="chat-messages" role="log" aria-label="Tin nhắn">
        {!chat.loaded && <Spin />}
        {chat.loaded && count === 0 && empty}
        {chat.messages.map((message) => (
          <div key={message.seq} className={message.mine ? 'chat-bubble chat-bubble--mine' : 'chat-bubble'}>
            <strong>{author(message)}</strong>
            {message.attachments.map((file, index) => (
              <ChatImage key={file.id} id={file.id} alt={`Ảnh ${index + 1} do ${author(message)} gửi lúc ${time(message.createdAt)}`} />
            ))}
            {message.attachmentCount > message.attachments.length && (
              <em>{message.attachmentCount - message.attachments.length} ảnh đã hết thời hạn lưu trữ</em>
            )}
            {/* Plain text: React escapes it; never render this as HTML. */}
            {message.body && <p>{message.body}</p>}
            <time dateTime={message.createdAt}>{time(message.createdAt)}{message.mine && receipt(message.seq)}</time>
          </div>
        ))}
        {chat.outbox.map((item) => (
          <div key={item.clientMessageId} className="chat-bubble chat-bubble--mine chat-bubble--pending">
            {item.attachmentIds.length > 0 && <em>{item.attachmentIds.length} ảnh</em>}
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
      <Composer conversationId={conversationId} disabled={composerBlock?.(chat.meta?.status)} onSend={chat.send} />
    </div>
  );
}
