import ChatCallButton from '../../../pages/call/ChatCallButton';
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { Alert, App, Avatar, Button, Mentions, Spin } from 'antd';
import type { MentionsRef } from 'antd/es/mentions';
import { Camera, Menu, Paperclip, Send } from 'lucide-react';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import FileCard from '../../../components/chat/FileCard';
import { ACCEPTED_TYPES, documentProblem, FILE_ACCEPT, imageProblem, isDocument, MAX_IMAGES, pastedFiles } from '../../../components/chat/logic';
import MessageActions from '../../../components/chat/MessageActions';
import PinnedBar from '../../../components/chat/PinnedBar';
import { shatter } from '../../../components/chat/shatter';
import { jumpTo } from '../../../components/chat/jumpTo';
import { mergeBySeq } from '../../../components/chat/logic';
import { createPoller, LIVE_POLL_MS, type Poller } from '../../../components/chat/polling';
import { playNewMessageSound } from '../../../components/chat/sound';
import {
  deleteGroup,
  deleteGroupMessage,
  getGroup,
  leaveGroup,
  listGroupMessages,
  listOlderGroupMessages,
  openGroupEvents,
  loadGroupFile,
  markGroupRead,
  sendGroupFile,
  pinGroupMessage,
  sendGroupMessage,
  setGroupAvatar,
  getVoiceStatus,
  transcribeVoice,
  type GroupMessage,
  type GroupDetail,
} from './api';
import { LATEST } from '../../../api/chat';
import { forgetThread, readThread, saveThread } from '../../../api/chatCache';
import { followSignals } from '../../../components/chat/stream';
import { createSendQueue, throttle } from '../../../components/chat/sendQueue';
import GroupAvatar from './GroupAvatar';
import GroupInfoDrawer from './GroupInfoDrawer';
import GroupLibrary from './GroupLibrary';
import { hasPref } from './prefs';
import InviteModal from './InviteModal';
import VoiceStrip, { VoiceButton } from '../../../features/voiceDictation/VoiceDictation';
import { readDictatedDraft, useVoiceDictation } from '../../../features/voiceDictation/useVoiceDictation';

/** Message text with the tagged names highlighted. Plain text only, never HTML. */
function withMentions(message: GroupMessage): Array<string | ReactElement> {
  let parts: Array<string | ReactElement> = [message.body];
  for (const { id, displayName } of message.mentions) {
    const token = `@${displayName}`;
    parts = parts.flatMap<string | ReactElement>((part) =>
      typeof part !== 'string'
        ? [part]
        : part.split(token).flatMap((text, i) => (i ? [<mark key={`${id}-${i}`}>{token}</mark>, text] : [text])),
    );
  }
  return parts;
}

const KEPT = 100;
type Snapshot = { messages: GroupMessage[]; group: GroupDetail | null; pinned?: GroupMessage[] };
type Outgoing = { clientMessageId: string; body: string; replyToId?: string; mentionIds: string[]; error?: string };

interface Pasted { id: string; file: File; url: string }

interface Props {
  groupId: string;
  onLeft: () => void;
  onOpenDirect: (id: string) => void;
}

/** Mount with `key={groupId}`. */
export default function GroupThread({ groupId, onLeft, onOpenDirect }: Props) {
  const { message: toast } = App.useApp();
  const cacheKey = `group:${groupId}`;
  const [cached] = useState(() => readThread<Snapshot>(cacheKey));
  const [allMessages, setMessages] = useState<GroupMessage[]>(cached?.messages ?? []);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set<string>());
  // Tin đã xoá biến mất hẳn, không để lại dòng thông báo.
  const messages = allMessages.filter((message) => !removed.has(message.id));
  const [group, setGroup] = useState<GroupDetail | null>(cached?.group ?? null);
  const members = group?.members ?? [];
  const [forget] = useState(() => (ids?: string[]) => {
    if (ids?.length) setRemoved((current) => new Set([...current, ...ids]));
  });
  const [showInfo, setShowInfo] = useState(false);
  const [loaded, setLoaded] = useState(!!cached);
  const [fatal, setFatal] = useState('');
  const [text, setText] = useState(() => readDictatedDraft(cacheKey) ?? '');
  const composer = useRef<MentionsRef>(null);
  const [inviting, setInviting] = useState(false);
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const [replyTo, setReplyTo] = useState<GroupMessage | null>(null);
  const [pinned, setPinned] = useState<GroupMessage[] | undefined>(cached?.pinned);
  const poller = useRef<Poller | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const avatarPicker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const voice = useVoiceDictation({
    draftKey: cacheKey,
    draft: text,
    setDraft: setText,
    maxLength: 4000,
    input: () => composer.current?.textarea,
    loadEnabled: getVoiceStatus,
    transcribe: (wav, signal) => transcribeVoice(groupId, wav, signal),
  });
  // Pasted files wait here to be looked at before they are sent.
  const [pasted, setPasted] = useState<Pasted[]>([]);
  const pastedRef = useRef(pasted);
  useEffect(() => {
    pastedRef.current = pasted;
  }, [pasted]);
  useEffect(() => () => pastedRef.current.forEach((item) => URL.revokeObjectURL(item.url)), []);
  const end = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ height: number; top: number } | null>(null);
  const loadingOlder = useRef(false);
  const wanted = useRef({ messages: false, all: false });
  const live = useRef(false);
  const [enqueue] = useState(() => createSendQueue());
  const [refresh] = useState(() => throttle(() => poller.current?.poke(), 1_000));

  useEffect(() => {
    let active = true;
    let cursor = cached?.messages.at(-1)?.seq ?? 0;
    let primed = !!cached;
    let heard = false;
    let readUpTo = 0;
    const sendRead = throttle(() => {
      const upTo = cursor;
      if (upTo <= readUpTo) return;
      const previous = readUpTo;
      readUpTo = upTo;
      void markGroupRead(groupId, upTo).catch(() => (readUpTo = previous));
    }, 3_000);
    const created = createPoller(
      async () => {
        // Members and messages are asked together, so neither waits for the other.
        const delta = primed && wanted.current.messages && !wanted.current.all;
        wanted.current = { messages: false, all: false };
        // New messages alone do not change the members.
        const detail = delta ? undefined : getGroup(groupId).then((next) => active && setGroup(next));
        let page;
        do {
          page = primed ? await listGroupMessages(groupId, cursor, delta) : await listOlderGroupMessages(groupId, LATEST);
          if (!active) return;
          const items = page.items;
          cursor = items.at(-1)?.seq ?? cursor;
          if (heard && !hasPref('muted', groupId) && items.some((item) => !item.mine && !item.system)) playNewMessageSound();
          setMessages((current) => mergeBySeq(current, items));
          forget(page.deletedIds);
          setLoaded(true);
          // On opening, hasMore means older messages, which wait for the reader.
        } while (primed && page.hasMore);
        primed = true;
        heard = true;
        if (!delta) setPinned(page.pinned);
        await detail;
        sendRead();
      },
      {
        environment: browserEnvironment,
        intervalMs: () => (live.current ? LIVE_POLL_MS : 4_000),
        onFatal: (error) => {
          forgetThread(cacheKey);
          if (active) setFatal((error as Error).message);
        },
      },
    );
    poller.current = created;
    // New messages are announced at once; polling stays as the fallback.
    const stopStream = followSignals(
      (signal) => openGroupEvents(groupId, signal),
      (event) => {
        if (event.type !== 'changed') return;
        wanted.current[event.only === 'messages' ? 'messages' : 'all'] = true;
        refresh();
      },
      (connected) => {
        const dropped = live.current && !connected;
        live.current = connected;
        if (dropped) created.poke();
      },
    );
    return () => {
      active = false;
      created.stop();
      stopStream();
    };
  }, [groupId, cacheKey, cached, refresh, forget]);

  useEffect(() => {
    if (loaded && !fatal) {
      saveThread(cacheKey, {
        messages: allMessages.filter((item) => !removed.has(item.id)).slice(-KEPT),
        group,
        pinned: pinned?.filter((item) => !removed.has(item.id)),
      } satisfies Snapshot);
    }
  }, [cacheKey, loaded, fatal, allMessages, removed, group, pinned]);

  // Paging counts deleted ones too, or a fully deleted page would be asked for again.
  const firstSeq = allMessages[0]?.seq;
  const lastSeq = messages.at(-1)?.seq;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lastSeq, outbox.length]);
  useLayoutEffect(() => {
    const box = list.current;
    if (box && anchor.current) box.scrollTop = anchor.current.top + box.scrollHeight - anchor.current.height;
    anchor.current = null;
  }, [firstSeq]);

  /** Resolves to the new oldest sequence, or undefined when nothing more came. */
  const loadOlder = async (before = firstSeq) => {
    if (!before || before <= 1 || loadingOlder.current) return undefined;
    loadingOlder.current = true;
    try {
      const page = await listOlderGroupMessages(groupId, before);
      const box = list.current;
      if (box) anchor.current = { height: box.scrollHeight, top: box.scrollTop };
      setMessages((current) => mergeBySeq(current, page.items));
      forget(page.deletedIds);
      return page.items[0]?.seq;
    } catch (error) {
      void toast.error((error as Error).message);
      return undefined;
    } finally {
      loadingOlder.current = false;
    }
  };
  const jump = async (seq: number) => {
    // A pinned message may be older than everything loaded, even when nothing is loaded.
    let oldest: number | undefined = firstSeq ?? Number.MAX_SAFE_INTEGER;
    while (oldest !== undefined && oldest > seq) oldest = await loadOlder(oldest);
    window.setTimeout(() => jumpTo(seq), 50);
  };

  const others = members.filter((member) => member.accepted && !member.me);

  const deliver = async (item: Outgoing) => {
    setOutbox((current) =>
      current.some((o) => o.clientMessageId === item.clientMessageId)
        ? current.map((o) => (o.clientMessageId === item.clientMessageId ? { ...item, error: undefined } : o))
        : [...current, item],
    );
    try {
      const sent = await enqueue(() =>
        sendGroupMessage(groupId, {
          body: item.body,
          clientMessageId: item.clientMessageId,
          replyToId: item.replyToId,
          mentionIds: item.mentionIds,
        }),
      );
      // Not advancing the poll cursor: colleagues' messages before this one are still to be read.
      setMessages((current) => mergeBySeq(current, [sent]));
      setOutbox((current) => current.filter((o) => o.clientMessageId !== item.clientMessageId));
      wanted.current.messages = true;
      refresh();
    } catch (error) {
      setOutbox((current) =>
        current.map((o) =>
          o.clientMessageId === item.clientMessageId ? { ...o, error: (error as Error).message } : o,
        ),
      );
    }
  };
  /** Shown at once; the id stays with it, so a retry stores the message once. */
  const send = () => {
    // Half a dictated message must not go out while the rest is on its way.
    if (voice.busy) return;
    // A failed recording that can still be retried stays; only a finished note is cleared.
    if (voice.state.phase === 'completed') voice.close();
    sendPasted();
    const body = text.trim();
    if (!body) return;
    setText('');
    setReplyTo(null);
    void deliver({
      clientMessageId: crypto.randomUUID(),
      body,
      replyToId: replyTo?.id,
      mentionIds: others.filter((m) => body.includes(`@${m.displayName}`)).map((m) => m.id),
    });
  };

  const sendFile = async (file: File) => {
    const problem = isDocument(file.name) ? documentProblem(file) : imageProblem(file);
    if (problem) return void toast.error(problem);
    setUploading(true);
    try {
      await sendGroupFile(groupId, file, crypto.randomUUID());
      poller.current?.poke();
    } catch (error) {
      void toast.error((error as Error).message);
    } finally {
      setUploading(false);
    }
  };
  const paste = (files: File[]) => {
    const added: Pasted[] = [];
    for (const file of files) {
      const problem = isDocument(file.name) ? documentProblem(file) : imageProblem(file);
      if (problem) void toast.error(problem);
      else if (pasted.length + added.length >= MAX_IMAGES) {
        void toast.error(`Tối đa ${MAX_IMAGES} tệp mỗi lần gửi.`);
        break;
      } else added.push({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) });
    }
    setPasted((current) => [...current, ...added]);
  };
  const unpaste = (item: Pasted) => {
    URL.revokeObjectURL(item.url);
    setPasted((current) => current.filter((o) => o.id !== item.id));
  };
  /** Queued ahead of the text typed with them; one that fails comes back to be sent again. */
  const sendPasted = () => {
    const items = pastedRef.current;
    if (!items.length) return;
    // Emptied at once, so a second Enter does not send them twice.
    pastedRef.current = [];
    setPasted([]);
    for (const item of items) {
      void enqueue(() => sendGroupFile(groupId, item.file, item.id)).then(
        () => {
          URL.revokeObjectURL(item.url);
          poller.current?.poke();
        },
        (error: Error) => {
          void toast.error(`Chưa gửi được ${item.file.name}: ${error.message}`);
          setPasted((current) => [...current, item]);
        },
      );
    }
  };
  const changeAvatar = async (file: File) => {
    const problem = imageProblem(file);
    if (problem) return void toast.error(problem);
    try {
      await setGroupAvatar(groupId, file);
      poller.current?.poke();
    } catch (error) {
      void toast.error((error as Error).message);
    }
  };
  /** Messages of one person sent close together read as one block. */
  const sameBlock = (a?: GroupMessage, b?: GroupMessage) =>
    !!a && !!b && !a.system && !b.system && a.mine === b.mine && a.senderName === b.senderName &&
    Math.abs(Date.parse(b.createdAt) - Date.parse(a.createdAt)) < 5 * 60_000;
  const isPinned = (id: string) => pinned?.some((item) => item.id === id);
  const pin = (id: string, value: boolean) =>
    pinGroupMessage(groupId, id, value).then(
      () => poller.current?.poke(),
      (error: Error) => void toast.error(error.message),
    );

  /** Chỉ gỡ tin khỏi màn hình khi server đã xoá. */
  const remove = async (message: GroupMessage) => {
    try {
      await deleteGroupMessage(groupId, message.id);
    } catch (error) {
      return void toast.error(`Chưa xoá được tin nhắn: ${(error as Error).message}`);
    }
    const bubble = document.querySelector<HTMLElement>(`.chat-messages [data-seq="${message.seq}"]`);
    if (bubble) await shatter(bubble).catch(() => undefined);
    setRemoved((current) => new Set([...current, message.id]));
    poller.current?.poke();
  };

  const pinnedItems = (pinned ?? [])
    .filter((item) => !removed.has(item.id))
    .map((item) => ({ id: item.id, seq: item.seq, text: `${item.senderName}: ${item.body.slice(0, 80) || item.file?.name}` }));

  if (fatal) return <Alert type="error" showIcon message={fatal} />;

  return (
    <div className="chat-thread">
      {group && (
        <header className="groups__header">
          {!group.direct && group.myRole !== 'member' ? (
            <button type="button" className="groups__avatar-button" title="Đổi ảnh nhóm" aria-label="Đổi ảnh nhóm" onClick={() => avatarPicker.current?.click()}>
              <GroupAvatar name={group.name} src={group.avatarUrl} size={40} />
              <Camera size={12} />
            </button>
          ) : (
            <GroupAvatar name={group.name} src={group.avatarUrl} direct={group.direct} size={40} />
          )}
          <input
            ref={avatarPicker}
            type="file"
            hidden
            accept={ACCEPTED_TYPES.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void changeAvatar(file);
            }}
          />
          <strong>{group.name}</strong>
          <ChatCallButton key={groupId} kind="group" id={groupId} />
          <Button type="text" icon={<Menu size={20} />} aria-label="Thông tin nhóm" title="Thông tin nhóm" onClick={() => setShowInfo(true)} />
        </header>
      )}
      {group && (
        <GroupInfoDrawer
          group={group}
          open={showInfo}
          pinned={pinnedItems}
          onClose={() => setShowInfo(false)}
          onChangeAvatar={() => avatarPicker.current?.click()}
          onChanged={() => poller.current?.poke()}
          onOpenDirect={onOpenDirect}
          onInvite={() => {
            setShowInfo(false);
            setInviting(true);
          }}
          onJump={(seq) => {
            setShowInfo(false);
            void jump(seq);
          }}
          onUnpin={(id) => void pin(id, false)}
          onLeave={() => leaveGroup(groupId).then(onLeft, (error: Error) => void toast.error(error.message))}
          onDelete={() => deleteGroup(groupId).then(() => (forgetThread(cacheKey), onLeft()), (error: Error) => void toast.error(`Chưa xoá được nhóm: ${error.message}`))}
        >
          <GroupLibrary
            groupId={groupId}
            messages={messages.filter((item) => !item.system)}
            hasOlder={firstSeq !== undefined && firstSeq > 1}
            onLoadOlder={() => loadOlder()}
            onJump={(seq) => {
              setShowInfo(false);
              void jump(seq);
            }}
          />
        </GroupInfoDrawer>
      )}
      {inviting && (
        <InviteModal
          groupId={groupId}
          onClose={() => {
            setInviting(false);
            poller.current?.poke();
          }}
        />
      )}
      <PinnedBar
        onJump={(seq) => void jump(seq)}
        items={pinnedItems}
        onUnpin={(id) => void pin(id, false)}
      />
      <div
        ref={list}
        className="chat-messages"
        role="log"
        aria-label="Tin nhắn nhóm"
        onScroll={(event) => {
          if (event.currentTarget.scrollTop < 400) void loadOlder();
        }}
      >
        {!loaded && <Spin />}
        {firstSeq !== undefined && firstSeq > 1 && (
          <Button type="link" size="small" onClick={() => void loadOlder()}>
            Xem tin cũ hơn
          </Button>
        )}
        {messages.map((message, index) => {
          if (message.system) {
            return (
              <p key={message.seq} data-seq={message.seq} className="groups__notice">
                <b>{message.mine ? 'Bạn' : message.senderName}</b> {message.body}{' '}
                <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString('vi-VN')}</time>
              </p>
            );
          }
          const first = !sameBlock(messages[index - 1], message);
          const last = !sameBlock(message, messages[index + 1]);
          return (
          <div key={message.seq} className={`groups__row${message.mine ? ' groups__row--mine' : ''}${first ? ' groups__row--first' : ''}`}>
            {!message.mine && !first && <span className="groups__spacer" />}
            {!message.mine && first && (
              <Avatar size={32} className="groups__face" src={members.find((m) => m.id === message.senderId)?.avatarUrl ?? undefined} alt={message.senderName}>
                {message.senderName.trim().split(' ').pop()?.[0]}
              </Avatar>
            )}
            <div
              data-seq={message.seq}
              className={`chat-bubble${message.mine ? ' chat-bubble--mine' : ''}${message.mentionsMe ? ' groups__tagged' : ''}`}
            >
              {!message.mine && first && !group?.direct && <strong>{message.senderName}</strong>}
              {message.replyTo && (
                <blockquote className="chat-quote" onClick={() => void jump(message.replyTo!.seq)}>
                  <b>{message.replyTo.senderName}</b>
                  {message.replyTo.excerpt.slice(0, 80)}
                </blockquote>
              )}
              {message.file && (
                <FileCard name={message.file.name} size={message.file.size} load={() => loadGroupFile(groupId, message.id)} />
              )}
              {message.body && <p>{withMentions(message)}</p>}
              <div className="chat-bubble__footer">
                {last && <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString('vi-VN')}</time>}
                <MessageActions
                  onReply={() => setReplyTo(message)}
                  pinned={isPinned(message.id)}
                  onPin={() => void pin(message.id, !isPinned(message.id))}
                  onDelete={message.mine ? () => void remove(message) : undefined}
                />
              </div>
            </div>
          </div>
          );
        })}
        {outbox.map((item) => (
          <div key={item.clientMessageId} className="chat-bubble chat-bubble--mine chat-bubble--pending">
            <p>{item.body}</p>
            {item.error ? (
              <span role="alert" className="chat-error">
                Gửi thất bại: {item.error}{' '}
                <Button size="small" onClick={() => void deliver(item)}>Thử lại</Button>{' '}
                <Button
                  size="small"
                  type="text"
                  onClick={() => setOutbox((current) => current.filter((o) => o.clientMessageId !== item.clientMessageId))}
                >
                  Bỏ
                </Button>
              </span>
            ) : (
              <span role="status">Đang gửi…</span>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      {replyTo && (
        <div className="chat-replying">
          <span>Trả lời {replyTo.mine ? 'chính bạn' : replyTo.senderName}: {replyTo.body.slice(0, 80) || replyTo.file?.name}</span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Hủy trả lời">✕</button>
        </div>
      )}
      {pasted.length > 0 && (
        <ul className="chat-drafts">
          {pasted.map((item) => (
            <li key={item.id}>
              {isDocument(item.file.name) ? (
                <span className="chat-drafts__file">{item.file.name}</span>
              ) : (
                <img src={item.url} alt={`Ảnh sắp gửi: ${item.file.name}`} />
              )}
              <button type="button" onClick={() => unpaste(item)} aria-label={`Bỏ ${item.file.name}`}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <VoiceStrip voice={voice} />
      <div
        className="chat-composer__row"
        onPaste={(event) => {
          const files = pastedFiles<File>(event.clipboardData);
          if (!files.length) return;
          event.preventDefault();
          paste(files);
        }}
      >
        <input
          ref={picker}
          type="file"
          hidden
          accept={`${FILE_ACCEPT},${ACCEPTED_TYPES.join(',')}`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void sendFile(file);
          }}
        />
        <Button icon={<Paperclip size={18} />} aria-label="Gửi tệp" title="Gửi tài liệu hoặc ảnh" loading={uploading} onClick={() => picker.current?.click()} />
        <Mentions
          ref={composer}
          value={text}
          onChange={setText}
          autoSize={{ minRows: 1, maxRows: 5 }}
          maxLength={4000}
          placement="top"
          placeholder="Nhập tin nhắn, gõ @ để tag"
          aria-label="Nội dung tin nhắn"
          options={others.map((member) => ({ value: member.displayName, label: member.displayName }))}
          style={{ flex: 1 }}
          onKeyDown={(event) => {
            // While the name list is open, Enter picks a name.
            const choosing = document.querySelector('.ant-mentions-dropdown:not(.ant-mentions-dropdown-hidden)');
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || choosing) return;
            event.preventDefault();
            send();
          }}
        />
        <VoiceButton voice={voice} />
        <Button type="primary" icon={<Send size={16} />} aria-label="Gửi tin nhắn" disabled={voice.busy || (!text.trim() && !pasted.length)} onClick={send} />
      </div>
    </div>
  );
}
