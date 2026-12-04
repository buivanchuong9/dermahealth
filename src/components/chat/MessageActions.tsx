import { useState } from 'react';
import { Popover } from 'antd';
import { Pin, Reply, SmilePlus } from 'lucide-react';

/** The server accepts exactly these. */
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export default function MessageActions({
  current,
  onReply,
  onReact,
  pinned,
  onPin,
}: {
  /** My reaction on this message, if any. */
  current?: string;
  /** Absent when nothing can be written. */
  onReply?: () => void;
  /** Absent where reactions are not offered. */
  onReact?: (emoji: string | null) => void;
  pinned?: boolean;
  onPin?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="chat-actions">
      {onReply && (
        <button type="button" onClick={onReply} aria-label="Trả lời tin này" title="Trả lời">
          <Reply size={14} />
        </button>
      )}
      {onPin && (
        <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={pinned ? 'Bỏ ghim' : 'Ghim tin này'} title={pinned ? 'Bỏ ghim' : 'Ghim'}>
          <Pin size={14} />
        </button>
      )}
      {onReact && <Popover
        open={open}
        onOpenChange={setOpen}
        trigger="click"
        content={
          <div className="chat-reaction-choices">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={current === emoji}
                onClick={() => {
                  setOpen(false);
                  onReact?.(current === emoji ? null : emoji);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        }
      >
        <button type="button" aria-label="Thả cảm xúc" title="Thả cảm xúc">
          <SmilePlus size={14} />
        </button>
      </Popover>}
    </span>
  );
}
