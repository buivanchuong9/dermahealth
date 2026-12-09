import { useEffect, useRef, useState } from 'react';
import { App, Badge } from 'antd';
import { createPoller } from './polling';
import { playNewMessageSound } from './sound';
import { attention } from '../../features/attention/store';
import { watchingEnvironment, watchingInterval } from '../../features/attention/pollEnvironment';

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
        const grew = last !== null && next > last;
        // Looking at that very screen is no reason to stay quiet when the tab is in the background.
        const watching = onThatScreen.current && document.visibilityState === 'visible';
        if (grew && !watching) {
          playNewMessageSound();
          if (document.visibilityState === 'visible') {
            notification.info({ key: label, message: `Có tin mới trong ${label}`, placement: 'bottomRight' });
          }
        }
        last = next;
        attention.set(`nav:${label}`, next);
        setCount(next);
      },
      // A role without access gets 403: the poller stops and no badge shows.
      { environment: watchingEnvironment, intervalMs: watchingInterval(), onFatal: () => undefined },
    );
    return () => {
      active = false;
      attention.set(`nav:${label}`, 0);
      poller.stop();
    };
  }, [load, label, notification]);

  return <Badge count={count} overflowCount={99} style={{ marginInlineStart: 8, boxShadow: 'none' }} />;
}
