import { useCallback, useRef, useState, type ChangeEvent, type ComponentRef } from 'react';
import { createPortal } from 'react-dom';
import { App, Button, Input, Tooltip } from 'antd';
import { ChevronRight, FileText, Headset, Minus, Paperclip, Send, Stethoscope, X } from 'lucide-react';
import { useChatAttachments } from './useChatAttachments';
import { useChatDoctor } from './useChatDoctor';
import { DEMO_CHAT, useDemoMessages } from './useDemoMessages';
import styles from './SupportChatWidget.module.scss';

// Gợi ý chủ đề: bấm vào chỉ điền sẵn ô nhập, chưa gửi đi đâu.
const SUGGESTIONS = ['Da tôi mới nổi mẩn', 'Hỏi về đơn thuốc', 'Hỏi lịch tái khám'];

interface SupportChatWidgetProps {
  open: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onRestore: () => void;
  /** Gọi sau khi người dùng xác nhận kết thúc phiên. */
  onClose: () => void;
}

/** Khung chat 1-1 với bác sĩ, ở góc dưới bên phải. Gửi/nhận mới chỉ là demo khi chạy dev. */
export default function SupportChatWidget({
  open,
  minimized,
  onMinimize,
  onRestore,
  onClose,
}: SupportChatWidgetProps) {
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { message } = App.useApp();
  const attachments = useChatAttachments((reason) => void message.warning(reason));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const chat = useDemoMessages();
  const doctor = useChatDoctor(open);
  const doctorName = doctor?.name ?? 'Bác sĩ';
  const canSend = DEMO_CHAT && (draft.trim() !== '' || attachments.items.length > 0);
  // Ref callback chạy lại khi có tin mới, đưa tin cuối vào tầm nhìn.
  const scrollToEnd = useCallback(
    (node: HTMLDivElement | null) => node?.scrollIntoView({ block: 'nearest' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chat.messages.length, chat.typing],
  );

  const send = () => {
    if (!canSend) return;
    chat.send(draft.trim(), attachments.take());
    setDraft('');
    inputRef.current?.focus();
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    attachments.add(event.target.files ?? []);
    event.target.value = ''; // cho phép chọn lại đúng tệp vừa gỡ
  };
  const inputRef = useRef<ComponentRef<typeof Input.TextArea>>(null);

  // Đóng popup xác nhận rồi trả con trỏ về ô nhập (chờ ô nhập hết bị `inert`).
  const resume = () => {
    setConfirming(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const endSession = () => {
    setDraft('');
    attachments.clear();
    chat.reset();
    setConfirming(false);
    onClose();
  };

  if (!open) return null;

  if (minimized) {
    return createPortal(
      <button
        type="button"
        className={styles.launcher}
        aria-label={draft ? 'Mở lại khung chat, có tin nhắn đang soạn' : 'Mở lại khung chat'}
        title="Mở lại khung chat"
        onClick={onRestore}
      >
        <Headset size={22} />
        {(draft || attachments.items.length > 0) && <span className={styles.dot} />}
      </button>,
      document.body,
    );
  }

  return createPortal(
    <section
      className={styles.panel}
      role="dialog"
      aria-label="Chat hỗ trợ"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        if (!confirming) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!confirming) attachments.add(event.dataTransfer.files);
      }}
      onPaste={(event) => {
        if (confirming || event.clipboardData.files.length === 0) return;
        event.preventDefault();
        attachments.add(event.clipboardData.files);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if (confirming) resume();
        else setConfirming(true);
      }}
    >
      <header className={styles.header}>
        <span className={styles.icon}><Stethoscope size={18} /></span>
        <div className={styles.heading}>
          <strong>Tư vấn da liễu</strong>
          <small>Trao đổi riêng 1-1</small>
        </div>
        <div className={styles.headerActions}>
          <Button
            type="text"
            icon={<Minus size={18} />}
            aria-label="Thu nhỏ khung chat"
            title="Thu nhỏ"
            disabled={confirming}
            onClick={onMinimize}
          />
          <Button
            type="text"
            icon={<X size={18} />}
            aria-label="Kết thúc phiên chat"
            title="Kết thúc phiên"
            disabled={confirming}
            onClick={() => setConfirming(true)}
          />
        </div>
      </header>

      <div className={styles.body} inert={confirming}>
        <div className={styles.message}>
          <span className={styles.sender}>DermaHealth</span>
          <p>Xin chào! Hãy mô tả tình trạng da và gửi kèm ảnh để bác sĩ nắm rõ hơn.</p>
        </div>

        {chat.messages.length === 0 && (
          <div className={styles.suggestions}>
            <small>Bạn muốn hỏi về</small>
            {SUGGESTIONS.map((text) => (
              <button key={text} type="button" onClick={() => {
                  setDraft(text);
                  inputRef.current?.focus();
                }}
              >
                {text}
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}

        {chat.messages.map((item) => (
          <div key={item.id} className={item.from === 'patient' ? styles.mine : styles.message}>
            {item.from === 'doctor' && <span className={styles.sender}>{doctorName}</span>}
            {item.files.map(({ id, file, previewUrl }) =>
              previewUrl ? (
                <img key={id} src={previewUrl} alt={file.name} />
              ) : (
                <span key={id} className={styles.fileName}>
                  <FileText size={16} /> {file.name}
                </span>
              ),
            )}
            {item.text && <p>{item.text}</p>}
            <time>{item.time}</time>
          </div>
        ))}

        {chat.typing && <div className={styles.typing} role="status" aria-label={`${doctorName} đang nhập`}><i /><i /><i /></div>}
        <div ref={scrollToEnd} />
      </div>

      <footer className={styles.footer} inert={confirming}>
        <div className={styles.composer}>
          {attachments.items.length > 0 && (
            <ul className={styles.files}>
              {attachments.items.map(({ id, file, previewUrl }) => (
                <li key={id} title={file.name}>
                  {previewUrl ? <img src={previewUrl} alt={file.name} /> : <FileText size={20} />}
                  {!previewUrl && <span>{file.name}</span>}
                  <button type="button" aria-label={`Gỡ ${file.name}`} onClick={() => attachments.remove(id)}>
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.row}>
            <Tooltip title="Đính kèm ảnh hoặc PDF (tối đa 10 MB)">
              <Button
                type="text"
                icon={<Paperclip size={18} />}
                aria-label="Đính kèm ảnh hoặc PDF"
                onClick={() => fileInputRef.current?.click()}
              />
            </Tooltip>
            <input
              ref={fileInputRef}
              type="file"
              hidden
              multiple
              accept="image/*,application/pdf"
              onChange={pick}
            />
            <Input.TextArea
              ref={inputRef}
              autoFocus
              autoSize={{ minRows: 1, maxRows: 4 }}
              variant="borderless"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Nhập tin nhắn..."
              onPressEnter={(event) => {
                // Shift+Enter xuống dòng; bỏ qua Enter khi bộ gõ đang ghép chữ.
                if (event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                send();
              }}
              aria-label="Nội dung tin nhắn"
            />
            {/* TODO: thay gửi demo bằng API nhắn tin. */}
            <Button className={styles.sendButton} type="primary" icon={<Send size={16} strokeWidth={2} />} aria-label="Gửi tin nhắn" disabled={!canSend} onClick={send} />
          </div>
        </div>

      </footer>

      {dragging && <div className={styles.dropHint}>Thả ảnh hoặc PDF vào đây</div>}

      {confirming && (
        <div className={styles.overlay}>
          <div className={styles.confirm} role="alertdialog" aria-labelledby="end-chat-title">
            <strong id="end-chat-title">Kết thúc phiên chat?</strong>
            <p>Bạn có muốn kết thúc phiên hiện tại không? Nội dung đang nhập và tệp đính kèm sẽ bị xóa.</p>
            <div className={styles.confirmActions}>
              <Button autoFocus onClick={resume}>Tiếp tục chat</Button>
              <Button type="primary" danger onClick={endSession}>Kết thúc</Button>
            </div>
          </div>
        </div>
      )}
    </section>,
    document.body,
  );
}
