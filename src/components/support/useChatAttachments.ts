import { useEffect, useRef, useState } from 'react';

const MAX_FILES = 5;
const MAX_SIZE = 10 * 1024 * 1024;

export interface ChatAttachment {
  id: string;
  file: File;
  /** Chỉ có với ảnh, dùng để xem trước. */
  previewUrl?: string;
}

const isAllowed = (file: File) => file.type.startsWith('image/') || file.type === 'application/pdf';

/** Giữ tệp đính kèm trong bộ nhớ trình duyệt, chưa tải lên máy chủ. */
export function useChatAttachments(onReject: (reason: string) => void) {
  const [items, setItems] = useState<ChatAttachment[]>([]);
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Giải phóng ảnh xem trước khi rời trang.
  useEffect(
    () => () => itemsRef.current.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl)),
    [],
  );

  const add = (files: Iterable<File>) => {
    const incoming = Array.from(files);
    const valid = incoming.filter((file) => isAllowed(file) && file.size <= MAX_SIZE);
    if (valid.length < incoming.length) onReject('Chỉ nhận ảnh hoặc PDF, tối đa 10 MB mỗi tệp.');

    const room = MAX_FILES - items.length;
    if (valid.length > room) onReject(`Tối đa ${MAX_FILES} tệp mỗi tin nhắn.`);

    const added = valid.slice(0, room).map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    }));
    setItems((current) => [...current, ...added]);
  };

  const remove = (id: string) => {
    const url = items.find((item) => item.id === id)?.previewUrl;
    if (url) URL.revokeObjectURL(url);
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const clear = () => {
    items.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
    setItems([]);
  };

  /** Chuyển tệp sang tin đã gửi: làm trống ô soạn nhưng giữ ảnh xem trước. */
  const take = () => {
    setItems([]);
    return items;
  };

  return { items, add, remove, clear, take };
}
