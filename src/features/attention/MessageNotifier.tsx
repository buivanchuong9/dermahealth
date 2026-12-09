import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { createPoller } from "../../components/chat/polling";
import { arrivalsOf, type Snapshot, type Watched } from "./arrivals";
import { watchingEnvironment, watchingInterval } from "./pollEnvironment";
import { notifyAway, previewEnabled } from "./systemNotify";

export interface MessageSource {
  key: string;
  load(): Promise<Array<Watched & { sender?: string | null }>>;
  /** Where the conversation is opened from a notice. */
  route(id: string): string;
}

/**
 * Like a chat site's notices: when a message arrives and the person is looking elsewhere (another
 * tab, another window), a notice names the conversation and who wrote what, and clicking it opens
 * that conversation. Watches also from a background tab. Renders nothing.
 */
export default function MessageNotifier({ sources }: { sources: MessageSource[] }) {
  const navigate = useNavigate();
  const go = useRef(navigate);
  useEffect(() => {
    go.current = navigate;
  }, [navigate]);

  useEffect(() => {
    const pollers = sources.map((source) => {
      let previous: Snapshot | null = null;
      return createPoller(
        async () => {
          const items = await source.load();
          const { arrivals, next } = arrivalsOf(previous, items);
          previous = next;
          for (const arrival of arrivals) {
            const shown = previewEnabled();
            notifyAway(shown ? arrival.title : "DermaHealth", {
              body: shown ? arrival.body : "Có tin nhắn mới",
              // One notice per conversation, replaced as more come, like Messenger.
              tag: `${source.key}:${arrival.id}`,
              onClick: () => go.current(source.route(arrival.id)),
            });
          }
        },
        // A role without access gets 403: the poller stops quietly.
        { environment: watchingEnvironment, intervalMs: watchingInterval(), onFatal: () => undefined },
      );
    });
    return () => pollers.forEach((poller) => poller.stop());
  }, [sources]);
  return null;
}
