import { useEffect, useRef, useState } from 'react';
import { App, Badge } from 'antd';
import { browserEnvironment } from './browserEnvironment';
import { createPoller } from './polling';
import { playNewMessageSound } from './sound';

/** Red unread count beside a menu item; rings when it grows while you are elsewhere. */
export default function NavBadge({ label, load, here }: { label: string; load: () => Promise<number>; here: boolean }) {
  const { notification } = App.useApp();
  const [count, setCount] = useState(0);
  const onThatScreen = useRef(here);

  useEffect(() => {
    onThatScreen.current = here;
  }, [here]);

  useEffect(() => {
    let active = true;
    // What was already unread on loading is shown, not announced.
    let last: number | null = null;
    const poller = createPoller(
      async () => {
        const next = await load();
        if (!active) return;
        if (last !== null && next > last && !onThatScreen.current) {
          playNewMessageSound();
          notification.info({ key: label, message: `Có tin mới trong ${label}`, placement: 'bottomRight' });
        }
        last = next;
        setCount(next);
      },
      // A role without access gets 403: the poller stops and no badge shows.
      { environment: browserEnvironment, intervalMs: 8_000, onFatal: () => undefined },
    );
    return () => {
      active = false;
      poller.stop();
    };
  }, [load, label, notification]);

  return <Badge count={count} overflowCount={99} style={{ marginInlineStart: 8, boxShadow: 'none' }} />;
}
