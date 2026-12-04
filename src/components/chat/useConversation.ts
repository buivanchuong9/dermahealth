import { useCallback, useEffect, useRef, useState } from 'react';
import { listMessages, markRead, sendMessage, type ChatMessage, type MessagePage } from '../../api/chat';
import { browserEnvironment } from './browserEnvironment';
import { mergeBySeq } from './logic';
import { createPoller, type Poller } from './polling';
import { playNewMessageSound } from './sound';

export interface OutgoingMessage {
  clientMessageId: string;
  body: string;
  attachmentIds: string[];
  state: 'sending' | 'failed';
  error?: string;
}

type Meta = Pick<MessagePage, 'status' | 'assignedStaffId'>;

/**
 * One conversation's thread. Mount it with `key={conversationId}`, so no state is
 * ever carried from one patient's conversation into another's.
 */
export function useConversation(conversationId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [outbox, setOutbox] = useState<OutgoingMessage[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const poller = useRef<Poller | null>(null);
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    // Advanced only by what polling has read, so a just-sent message never skips older ones.
    let cursor = 0;
    let readUpTo = 0;
    let active = true;
    // The history shown on opening is not news.
    let primed = false;
    const created = createPoller(
      async () => {
        let page: MessagePage;
        do {
          page = await listMessages(conversationId, cursor);
          if (!active) return;
          cursor = page.items.at(-1)?.seq ?? cursor;
          const items = page.items;
          if (primed && items.some((item) => !item.mine)) playNewMessageSound();
          setMessages((current) => mergeBySeq(current, items));
        } while (page.hasMore);
        primed = true;
        setMeta({ status: page.status, assignedStaffId: page.assignedStaffId });
        setLoaded(true);
        setOffline(false);
        if (cursor > readUpTo) {
          await markRead(conversationId, cursor);
          readUpTo = cursor;
        }
      },
      {
        environment: browserEnvironment,
        onFatal: (error) => active && setFatal((error as Error).message),
        onError: () => active && setOffline(true),
      },
    );
    poller.current = created;
    return () => {
      active = false;
      created.stop();
    };
  }, [conversationId]);

  const deliver = useCallback(
    async (message: OutgoingMessage) => {
      const { clientMessageId } = message;
      if (inFlight.current.has(clientMessageId)) return;
      inFlight.current.add(clientMessageId);
      setOutbox((current) => [
        ...current.filter((item) => item.clientMessageId !== clientMessageId),
        { ...message, state: 'sending', error: undefined },
      ]);
      try {
        const sent = await sendMessage(conversationId, {
          clientMessageId,
          body: message.body || undefined,
          attachmentIds: message.attachmentIds.length ? message.attachmentIds : undefined,
        });
        setMessages((current) => mergeBySeq(current, [sent]));
        setOutbox((current) => current.filter((item) => item.clientMessageId !== clientMessageId));
        poller.current?.poke();
      } catch (error) {
        setOutbox((current) =>
          current.map((item) =>
            item.clientMessageId === clientMessageId
              ? { ...item, state: 'failed', error: (error as Error).message }
              : item,
          ),
        );
      } finally {
        inFlight.current.delete(clientMessageId);
      }
    },
    [conversationId],
  );

  /** The id is made here once; retries reuse it, so the server stores the message once. */
  const send = useCallback(
    (body: string, attachmentIds: string[]) =>
      void deliver({ clientMessageId: crypto.randomUUID(), body, attachmentIds, state: 'sending' }),
    [deliver],
  );

  const dismiss = useCallback(
    (clientMessageId: string) =>
      setOutbox((current) => current.filter((item) => item.clientMessageId !== clientMessageId)),
    [],
  );

  return {
    messages,
    // A reply that was stored but whose response was lost arrives by polling.
    outbox: outbox.filter((item) => !messages.some((m) => m.clientMessageId === item.clientMessageId)),
    meta,
    loaded,
    offline,
    fatal,
    send,
    retry: deliver,
    dismiss,
  };
}
