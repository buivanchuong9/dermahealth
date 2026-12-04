import { Pin, X } from 'lucide-react';
import { jumpTo } from './jumpTo';

export interface PinnedItem {
  id: string;
  seq: number;
  text: string;
}

export default function PinnedBar({ items, onUnpin }: { items: PinnedItem[]; onUnpin: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="chat-pinned" aria-label="Tin đã ghim">
      {items.map((item) => (
        <li key={item.id}>
          <Pin size={14} aria-hidden="true" />
          <button type="button" onClick={() => jumpTo(item.seq)}>{item.text}</button>
          <button type="button" aria-label="Bỏ ghim" title="Bỏ ghim" onClick={() => onUnpin(item.id)}>
            <X size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}
