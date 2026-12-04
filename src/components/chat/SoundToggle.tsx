import { useState } from 'react';
import { Switch } from 'antd';
import { playNewMessageSound, setSoundEnabled, soundEnabled } from './sound';

export default function SoundToggle() {
  const [on, setOn] = useState(soundEnabled);
  return (
    <label>
      <Switch
        size="small"
        checked={on}
        onChange={(next) => {
          setSoundEnabled(next);
          setOn(next);
          // Lets the user hear what they just switched on.
          if (next) playNewMessageSound();
        }}
      />{' '}
      Âm báo tin mới
    </label>
  );
}
