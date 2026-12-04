import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button, Input, Progress } from 'antd';
import { Camera, ImagePlus, Paperclip, Send, X } from 'lucide-react';
import EmojiPicker from './EmojiPicker';
import { discardAttachment, sendTyping, uploadAttachment } from '../../api/chat';
import { ACCEPTED_TYPES, documentProblem, FILE_ACCEPT, imageProblem, isDocument, MAX_BODY_LENGTH, MAX_IMAGES, pastedFiles } from './logic';

interface Draft {
  key: string;
  previewUrl: string;
  /** Set for documents, which show their name instead of a picture. */
  name?: string;
  progress: number;
  attachmentId?: string;
  error?: string;
  abort: AbortController;
}

export default function Composer({
  conversationId,
  disabled,
  onSend,
  replyingTo,
  onCancelReply,
}: {
  conversationId: string;
  /** Why nothing can be written, or undefined. */
  disabled?: string;
  onSend: (body: string, attachmentIds: string[]) => void;
  /** One line naming the message being answered. */
  replyingTo?: string;
  onCancelReply?: () => void;
}) {
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [notice, setNotice] = useState('');
  const library = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const documents = useRef<HTMLInputElement>(null);
  const draftsRef = useRef(drafts);
  // What is waiting to be sent, emptied the moment it is: a second click or key press
  // that arrives before React re-renders finds nothing to send again.
  const textRef = useRef('');
  const typedAt = useRef(0);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(
    () => () =>
      draftsRef.current.forEach((draft) => {
        draft.abort.abort();
        URL.revokeObjectURL(draft.previewUrl);
        // Unsent uploads also expire by themselves after a day.
        if (draft.attachmentId) void discardAttachment(draft.attachmentId).catch(() => undefined);
      }),
    [],
  );

  const patch = (key: string, change: Partial<Draft>) =>
    setDrafts((current) => current.map((d) => (d.key === key ? { ...d, ...change } : d)));

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ''; // the same file can be chosen again
    attach(files);
  };

  const attach = (files: File[]) => {
    const problems: string[] = [];
    let room = MAX_IMAGES - drafts.length;
    for (const file of files) {
      const document_ = isDocument(file.name);
      const problem = document_ ? documentProblem(file) : imageProblem(file);
      if (problem) problems.push(`${file.name}: ${problem}`);
      else if (room <= 0) problems.push(`Tối đa ${MAX_IMAGES} tệp mỗi tin nhắn.`);
      else {
        room -= 1;
        const draft: Draft = {
          key: crypto.randomUUID(),
          previewUrl: URL.createObjectURL(file),
          name: document_ ? file.name : undefined,
          progress: 0,
          abort: new AbortController(),
        };
        setDrafts((current) => [...current, draft]);
        uploadAttachment(conversationId, file, (progress) => patch(draft.key, { progress }), draft.abort.signal)
          .then(({ id }) => {
            // Removed while the server was still answering.
            if (draft.abort.signal.aborted) return discardAttachment(id);
            patch(draft.key, { attachmentId: id, progress: 100 });
          })
          .catch((error: Error) => {
            if (error.name !== 'AbortError') patch(draft.key, { error: error.message });
          });
      }
    }
    setNotice([...new Set(problems)].join(' '));
  };

  const remove = (draft: Draft) => {
    draft.abort.abort();
    URL.revokeObjectURL(draft.previewUrl);
    if (draft.attachmentId) void discardAttachment(draft.attachmentId).catch(() => undefined);
    setDrafts((current) => current.filter((d) => d.key !== draft.key));
  };

  const ready = drafts.every((draft) => draft.attachmentId);
  const canSend = !disabled && ready && (text.trim() !== '' || drafts.length > 0);

  const submit = () => {
    const body = textRef.current.trim();
    const current = draftsRef.current;
    if (disabled || current.some((draft) => !draft.attachmentId)) return;
    if (!body && current.length === 0) return;
    textRef.current = '';
    // These uploads now belong to the message: leaving the page must not discard them.
    draftsRef.current = [];
    current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
    setDrafts([]);
    setText('');
    setNotice('');
    onSend(body, current.map((draft) => draft.attachmentId!));
  };

  if (disabled) return <p className="chat-composer chat-composer--disabled">{disabled}</p>;

  return (
    <div className="chat-composer">
      {notice && <p className="chat-error" role="alert">{notice}</p>}
      {drafts.length > 0 && (
        <ul className="chat-drafts">
          {drafts.map((draft, index) => (
            <li key={draft.key}>
              {draft.name ? (
                <span className="chat-drafts__file">{draft.name}</span>
              ) : (
                <img src={draft.previewUrl} alt={`Ảnh ${index + 1} sắp gửi`} />
              )}
              {draft.error ? (
                <span className="chat-error" role="alert">{draft.error}</span>
              ) : (
                !draft.attachmentId && <Progress percent={Math.min(draft.progress, 99)} size="small" showInfo={false} />
              )}
              <button type="button" onClick={() => remove(draft)} aria-label={draft.attachmentId ? `Bỏ ảnh ${index + 1}` : `Hủy tải ảnh ${index + 1}`}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {replyingTo && (
        <div className="chat-replying">
          <span>{replyingTo}</span>
          <button type="button" onClick={onCancelReply} aria-label="Bỏ trả lời"><X size={14} /></button>
        </div>
      )}
      <div className="chat-composer__row">
        <input ref={library} type="file" hidden multiple accept={ACCEPTED_TYPES.join(',')} onChange={pick} />
        <input ref={camera} type="file" hidden accept={ACCEPTED_TYPES.join(',')} capture="environment" onChange={pick} />
        <input ref={documents} type="file" hidden multiple accept={FILE_ACCEPT} onChange={pick} />
        <Button icon={<Paperclip size={18} />} aria-label="Đính kèm tài liệu" title="Gửi tài liệu" onClick={() => documents.current?.click()} />
        <Button icon={<ImagePlus size={18} />} aria-label="Chọn ảnh từ thư viện" title="Chọn ảnh" onClick={() => library.current?.click()} />
        <Button icon={<Camera size={18} />} aria-label="Chụp ảnh" title="Chụp ảnh" onClick={() => camera.current?.click()} />
        <EmojiPicker
          onPick={(emoji) => {
            const next = textRef.current + emoji;
            if (next.length > MAX_BODY_LENGTH) return;
            textRef.current = next;
            setText(next);
          }}
        />
        <Input.TextArea
          value={text}
          maxLength={MAX_BODY_LENGTH}
          autoSize={{ minRows: 1, maxRows: 5 }}
          placeholder="Nhập tin nhắn..."
          aria-label="Nội dung tin nhắn"
          onPaste={(event) => {
            const files = pastedFiles<File>(event.clipboardData);
            if (!files.length) return;
            event.preventDefault();
            attach(files);
          }}
          onChange={(event) => {
            textRef.current = event.target.value;
            setText(event.target.value);
            if (event.target.value.trim() && Date.now() - typedAt.current > 3_000) {
              typedAt.current = Date.now();
              void sendTyping(conversationId).catch(() => undefined);
            }
          }}
          onPressEnter={(event) => {
            if (event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
        />
        <Button type="primary" icon={<Send size={16} />} aria-label="Gửi tin nhắn" disabled={!canSend} onClick={submit} />
      </div>
    </div>
  );
}
