import { useState } from 'react';
import { Button, Popover } from 'antd';
import { Smile } from 'lucide-react';

const EMOJIS = [
  '😀', '😄', '😁', '😂', '🙂', '😉', '😊', '😍', '😘', '😋',
  '😎', '🤗', '🤔', '😐', '😴', '😌', '😟', '😢', '😭', '😰',
  '😳', '😡', '🤒', '🤕', '🤧', '🥵', '😷', '👍', '👎', '👌',
  '🙏', '👏', '💪', '👋', '❤️', '💔', '🎉', '✅', '❌', '⏰',
];

/** The system's own emoji, inserted as plain text. */
export default function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      content={
        <div className="chat-emojis">
          {EMOJIS.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onPick(emoji)}>{emoji}</button>
          ))}
        </div>
      }
    >
      <Button icon={<Smile size={18} />} aria-label="Chèn biểu tượng cảm xúc" title="Biểu tượng cảm xúc" />
    </Popover>
  );
}
