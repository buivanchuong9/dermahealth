import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteMessage,
  LATEST,
  listMessages,
  listOlderMessages,
  markRead,
  openConversationEvents,
  pinMessage,
  reactToMessage,
  sendMessage,
  type ChatMessage,
  type MessagePage,
  type Reaction,
} from '../../api/chat';
import { forgetThread, readThread, saveThread } from '../../api/chatCache';
import { followSignals } from './stream';
import { browserEnvironment } from './browserEnvironment';
import { mergeBySeq, withoutRemoved } from './logic';
import { createPoller, LIVE_POLL_MS, POLL_MS, type Poller } from './polling';
import { createSendQueue, throttle } from './sendQueue';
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
/** Newest messages kept for reopening; older ones are loaded again on demand. */
const KEPT = 100;
type Snapshot = {
  messages: ChatMessage[];
  meta: Meta | null;
  reactions?: Reaction[];
  pinned?: MessagePage['pinned'];
};
/** Read receipts are gathered, not sent for every message. */
const READ_GAP_MS = 3_000;
/** The sender repeats the signal every 3 seconds while typing. */
const TYPING_SHOWN_MS = 4_000;

/**
 * One conversation's thread. Mount it with `key={conversationId}`, so no state is
 * ever carried from one patient's conversation into another's.
 */
export function useConversation(conversationId: string, mySide: 'patient' | 'staff') {
  const cacheKey = `${mySide}:${conversationId}`;
  const [cached] = useState(() => readThread<Snapshot>(cacheKey));
  const [messages, setMessages] = useState<ChatMessage[]>(cached?.messages ?? []);
  const [outbox, setOutbox] = useState<OutgoingMessage[]>([]);
  const [meta, setMeta] = useState<Meta | null>(cached?.meta ?? null);
  const [loaded, setLoaded] = useState(!!cached);
  const [offline, setOffline] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [reactions, setReactions] = useState<Reaction[] | undefined>(cached?.reactions);
  const [pinned, setPinned] = useState<MessagePage['pinned']>(cached?.pinned);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set<string>());
  const poller = useRef<Poller | null>(null);
  const inFlight = useRef(new Set<string>());
  /** What the next read has to cover: only new messages, or everything. */
  const wanted = useRef({ messages: false, all: false });
  const live = useRef(false);
  const [enqueue] = useState(() => createSendQueue());
  // A burst of signals (many messages in a row) is one reload, not one each.
  const [refresh] = useState(() => throttle(() => poller.current?.poke(), 1_000));
  /** Oldest sequence loaded so far; 0 while there is none. */
  const oldest = useRef(cached?.messages[0]?.seq ?? 0);
  const olderRequest = useRef<Promise<number> | null>(null);
  const [oldestSeq, setOldestSeq] = useState(cached?.messages[0]?.seq ?? 0);
  /** Older messages were all deleted: there is nothing more to ask for. */
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    // Advanced only by what polling has read, so a just-sent message never skips older ones.
    let cursor = cached?.messages.at(-1)?.seq ?? 0;
    let readUpTo = 0;
    let active = true;
    // The history shown on opening is not news.
    let primed = !!cached;
    let heard = false;
    const sendRead = throttle(() => {
      const upTo = cursor;
      if (upTo <= readUpTo) return;
      const previous = readUpTo;
      readUpTo = upTo;
      // Tried again with the next read if it fails.
      void markRead(conversationId, upTo).catch(() => (readUpTo = previous));
    }, READ_GAP_MS);
    const created = createPoller(
      async () => {
        let page: MessagePage;
        // A timed poll asks for neither flag and so reads everything.
        const delta = primed && wanted.current.messages && !wanted.current.all;
        wanted.current = { messages: false, all: false };
        do {
          // Opening reads only the newest page; after that, everything newer than it.
          page = primed
            ? await listMessages(conversationId, cursor, oldest.current, delta)
            : await listOlderMessages(conversationId, LATEST);
          if (!active) return;
          if (!oldest.current && page.items.length) {
            oldest.current = page.items[0].seq;
            setOldestSeq(oldest.current);
          }
          cursor = page.items.at(-1)?.seq ?? cursor;
          const items = page.items;
          if (heard && items.some((item) => !item.mine)) {
            playNewMessageSound();
            setTyping(false);
          }
          setMessages((current) => mergeBySeq(current, items));
          // On opening, hasMore means older messages, which wait for the reader to ask.
        } while (primed && page.hasMore);
        primed = true;
        heard = true;
        const gone = page.deletedIds;
        if (gone?.length) setRemoved((current) => new Set([...current, ...gone]));
        if (!delta) {
          setReactions(page.reactions);
          setPinned(page.pinned);
        }
        setMeta((current) => ({
          status: page.status,
          assignedStaffId: page.assignedStaffId,
          peerReadSeq: delta ? current?.peerReadSeq : page.peerReadSeq,
          peerOnline: delta ? current?.peerOnline : page.peerOnline,
        }));
        setLoaded(true);
        setOffline(false);
        if (cursor > readUpTo) sendRead();
      },
      {
        environment: browserEnvironment,
        intervalMs: () => (live.current ? LIVE_POLL_MS : POLL_MS),
        onFatal: (error) => {
          forgetThread(cacheKey);
          if (active) setFatal((error as Error).message);
        },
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
        live.current = false;
        setTyping(false);
        return;
      }
      stopStream ??= followSignals(
        (signal) => openConversationEvents(conversationId, signal),
        (event) => {
          if (event.type === 'changed') {
            wanted.current[event.only === 'messages' ? 'messages' : 'all'] = true;
            refresh();
            return;
          }
          // Signals of my own side (another tab, a colleague) are not "the other person".
          if (event.side !== mySide) {
            setTyping(true);
            window.clearTimeout(typingTimer);
            typingTimer = window.setTimeout(() => setTyping(false), TYPING_SHOWN_MS);
          }
        },
        (connected) => {
          const dropped = live.current && !connected;
          live.current = connected;
          // Re-arms the timer at the faster pace.
          if (dropped) created.poke();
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
  }, [conversationId, mySide, cacheKey, cached, refresh]);

  useEffect(() => {
    if (loaded && !fatal) {
      const kept = withoutRemoved(messages, removed).slice(-KEPT);
      saveThread(cacheKey, { messages: kept, meta, reactions, pinned } satisfies Snapshot);
    }
  }, [cacheKey, loaded, fatal, messages, removed, meta, reactions, pinned]);

  /**
   * Loads the page before what is shown and resolves to the new oldest sequence.
   * beforeApply runs just before the list changes, to remember the scroll position.
   */
  const loadOlder = useCallback(
    (beforeApply?: () => void): Promise<number> => {
      if (oldest.current <= 1) return Promise.resolve(oldest.current);
      olderRequest.current ??= listOlderMessages(conversationId, oldest.current)
        .then((page) => {
          const gone = page.deletedIds;
          if (gone?.length) setRemoved((current) => new Set([...current, ...gone]));
          if (!page.hasMore) setExhausted(true);
          if (page.items.length) {
            beforeApply?.();
            oldest.current = page.items[0].seq;
            setOldestSeq(oldest.current);
            setMessages((current) => mergeBySeq(current, page.items));
            // Reactions of the older messages come with the next poll.
            poller.current?.poke();
          }
          return oldest.current;
        })
        .finally(() => {
          olderRequest.current = null;
        });
      return olderRequest.current;
    },
    [conversationId],
  );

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
        const sent = await enqueue(() =>
          sendMessage(conversationId, {
            clientMessageId,
            body: message.body || undefined,
            attachmentIds: message.attachmentIds.length ? message.attachmentIds : undefined,
            replyToId: message.replyToId,
          }),
        );
        setMessages((current) => mergeBySeq(current, [sent]));
        setOutbox((current) => current.filter((item) => item.clientMessageId !== clientMessageId));
        wanted.current.messages = true;
        refresh();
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
    [conversationId, enqueue, refresh],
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

  const visible = withoutRemoved(messages, removed);

  return {
    // Xoá là biến mất hẳn, không để lại dòng "tin đã thu hồi".
    messages: visible,
    remove,
    // Sequences have no gaps, so anything above 1 has older messages behind it,
    // unless the server has said there is nothing left to show there.
    hasOlder: !exhausted && oldestSeq > 1,
    loadOlder,
    // A reply that was stored but whose response was lost arrives by polling.
    outbox: outbox.filter((item) => !messages.some((m) => m.clientMessageId === item.clientMessageId)),
    meta,
    typing,
    reactions,
    react,
    // Pins come from the server for the whole conversation, loaded or not; only
    // one just deleted is dropped before the next read.
    pinned: pinned?.filter((item) => !removed.has(item.id)),
    pin,
    loaded,
    offline,
    fatal,
    send,
    retry: deliver,
    dismiss,
  };
}
