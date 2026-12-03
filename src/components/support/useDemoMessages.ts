import { useEffect, useRef, useState } from 'react';
import type { ChatAttachment } from './useChatAttachments';

/** Chỉ bật khi chạy dev. Bản build thật không gửi tin giả cho người dùng. */
export const DEMO_CHAT = import.meta.env.DEV;

export interface ChatMessage {
  id: string;
  from: 'patient' | 'doctor';
  text: string;
  files: ChatAttachment[];
  time: string;
}

const createMessage = (from: ChatMessage['from'], text: string, files: ChatAttachment[] = []): ChatMessage => ({
  id: crypto.randomUUID(),
  from,
  text,
  files,
  time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
});

const revoke = (messages: ChatMessage[]) =>
  messages.forEach((m) => m.files.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl)));

/** Tin nhắn mẫu trong bộ nhớ để xem giao diện. Thay bằng API nhắn tin khi backend sẵn sàng. */
export function useDemoMessages() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const messagesRef = useRef(messages);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      revoke(messagesRef.current);
    },
    [],
  );

  const send = (text: string, files: ChatAttachment[]) => {
    setMessages((current) => [...current, createMessage('patient', text, files)]);
    setTyping(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setTyping(false);
      setMessages((current) => [
        ...current,
        createMessage('doctor', 'Chào bạn, tình trạng này bắt đầu từ khi nào? Có ngứa hay đau rát không?'),
      ]);
    }, 1500);
  };

  const reset = () => {
    window.clearTimeout(timer.current);
    revoke(messages);
    setMessages([]);
    setTyping(false);
  };

  return { messages, typing, send, reset };
}
