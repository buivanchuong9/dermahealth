import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteMessage,
  listMessages,
  markRead,
  openConversationEvents,
  pinMessage,
  reactToMessage,
  sendMessage,
  type ChatMessage,
  type MessagePage,
  type Reaction,
} from '../../api/chat';
import { followSignals } from './stream';
import { browserEnvironment } from './browserEnvironment';
import { mergeBySeq } from './logic';
import { createPoller, type Poller } from './polling';
import { playNewMessageSound } from './sound';

export interface OutgoingMessage {
  clientMessageId: string;
  body: string;
  attachmentIds: string[];
  replyToId?: string;
  state: 'sending' | 'failed';
  error?: string;
}

type Meta = Pick<MessagePage, 'status' | 'assignedStaffId' | 'peerReadSeq' | 'peerOnline'>;
/** The sender repeats the signal every 3 seconds while typing. */
const TYPING_SHOWN_MS = 4_000;

/**
 * One conversation's thread. Mount it with `key={conversationId}`, so no state is
 * ever carried from one patient's conversation into another's.
 */
export function useConversation(conversationId: string, mySide: 'patient' | 'staff') {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [outbox, setOutbox] = useState<OutgoingMessage[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [reactions, setReactions] = useState<Reaction[] | undefined>();
  const [pinned, setPinned] = useState<MessagePage['pinned']>();
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set<string>());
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
          if (primed && items.some((item) => !item.mine)) {
            playNewMessageSound();
            setTyping(false);
          }
          setMessages((current) => mergeBySeq(current, items));
        } while (page.hasMore);
        primed = true;
        const gone = page.deletedIds;
        if (gone?.length) setRemoved((current) => new Set([...current, ...gone]));
        setReactions(page.reactions);
        setPinned(page.pinned);
        setMeta({
          status: page.status,
          assignedStaffId: page.assignedStaffId,
          peerReadSeq: page.peerReadSeq,
          peerOnline: page.peerOnline,
        });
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

    // The stream is open only while the page is visible, so "online" and "read" stay honest.
    let stopStream: (() => void) | null = null;
    let typingTimer: number | undefined;
    const follow = () => {
      if (!browserEnvironment.isVisible()) {
        stopStream?.();
        stopStream = null;
        setTyping(false);
        return;
      }
      stopStream ??= followSignals(
        (signal) => openConversationEvents(conversationId, signal),
        (event) => {
          if (event.type === 'changed') {
            created.poke();
            return;
          }
          // Signals of my own side (another tab, a colleague) are not "the other person".
          if (event.side !== mySide) {
            setTyping(true);
            window.clearTimeout(typingTimer);
            typingTimer = window.setTimeout(() => setTyping(false), TYPING_SHOWN_MS);
          }
        },
      );
    };
    const unwatch = browserEnvironment.onVisibilityChange(follow);
    follow();
    return () => {
      active = false;
      created.stop();
      unwatch();
      stopStream?.();
      window.clearTimeout(typingTimer);
    };
  }, [conversationId, mySide]);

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
          replyToId: message.replyToId,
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
    (body: string, attachmentIds: string[], replyToId?: string) =>
      void deliver({
        clientMessageId: crypto.randomUUID(),
        body,
        attachmentIds,
        replyToId,
        state: 'sending',
      }),
    [deliver],
  );

  const react = useCallback(
    async (messageId: string, emoji: string | null) => {
      await reactToMessage(conversationId, messageId, emoji);
      poller.current?.poke();
    },
    [conversationId],
  );

  const pin = useCallback(
    async (messageId: string, value: boolean) => {
      await pinMessage(conversationId, messageId, value);
      poller.current?.poke();
    },
    [conversationId],
  );

  /** Gỡ tin khỏi màn hình sau khi `animate` chạy xong; server từ chối thì tin giữ nguyên. */
  const remove = useCallback(
    async (messageId: string, animate: () => Promise<void>) => {
      await deleteMessage(conversationId, messageId);
      await animate().catch(() => undefined);
      setRemoved((current) => new Set([...current, messageId]));
      poller.current?.poke();
    },
    [conversationId],
  );

  const dismiss = useCallback(
    (clientMessageId: string) =>
      setOutbox((current) => current.filter((item) => item.clientMessageId !== clientMessageId)),
    [],
  );

  return {
    // Xoá là biến mất hẳn, không để lại dòng "tin đã thu hồi".
    messages: messages.filter((message) => !message.deleted && !removed.has(message.id)),
    remove,
    // A reply that was stored but whose response was lost arrives by polling.
    outbox: outbox.filter((item) => !messages.some((m) => m.clientMessageId === item.clientMessageId)),
    meta,
    typing,
    reactions,
    react,
    pinned,
    pin,
    loaded,
    offline,
    fatal,
    send,
    retry: deliver,
    dismiss,
  };
}
