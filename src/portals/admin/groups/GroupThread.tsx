import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Alert, App, Avatar, Button, Mentions, Popconfirm, Spin, Tag } from 'antd';
import { Paperclip, Send, UserPlus } from 'lucide-react';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import FileCard from '../../../components/chat/FileCard';
import { ACCEPTED_TYPES, documentProblem, FILE_ACCEPT, imageProblem, isDocument } from '../../../components/chat/logic';
import MessageActions from '../../../components/chat/MessageActions';
import PinnedBar from '../../../components/chat/PinnedBar';
import { jumpTo } from '../../../components/chat/jumpTo';
import { mergeBySeq } from '../../../components/chat/logic';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { playNewMessageSound } from '../../../components/chat/sound';
import {
  getGroup,
  leaveGroup,
  listGroupMessages,
  loadGroupFile,
  markGroupRead,
  sendGroupFile,
  pinGroupMessage,
  sendGroupMessage,
  type GroupMessage,
  type Member,
} from './api';
import InviteModal from './InviteModal';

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

/** Mount with `key={groupId}`. */
export default function GroupThread({ groupId, onLeft }: { groupId: string; onLeft: () => void }) {
  const { message: toast } = App.useApp();
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fatal, setFatal] = useState('');
  const [text, setText] = useState('');
  const [inviting, setInviting] = useState(false);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<GroupMessage | null>(null);
  const [pinned, setPinned] = useState<GroupMessage[] | undefined>();
  const poller = useRef<Poller | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // Kept until the server confirms, so a retry stores the message once.
  const pending = useRef<{ body: string; replyToId?: string; id: string } | null>(null);

  useEffect(() => {
    let active = true;
    let cursor = 0;
    let primed = false;
    const created = createPoller(
      async () => {
        const group = await getGroup(groupId);
        let page;
        const before = cursor;
        do {
          page = await listGroupMessages(groupId, cursor);
          if (!active) return;
          const items = page.items;
          cursor = items.at(-1)?.seq ?? cursor;
          if (primed && items.some((item) => !item.mine)) playNewMessageSound();
          setMessages((current) => mergeBySeq(current, items));
        } while (page.hasMore);
        primed = true;
        setPinned(page.pinned);
        setMembers(group.members);
        setLoaded(true);
        if (cursor > before) await markGroupRead(groupId, cursor);
      },
      {
        environment: browserEnvironment,
        intervalMs: 4_000,
        onFatal: (error) => active && setFatal((error as Error).message),
      },
    );
    poller.current = created;
    return () => {
      active = false;
      created.stop();
    };
  }, [groupId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length]);

  const others = members.filter((member) => member.accepted && !member.me);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    const replyToId = replyTo?.id;
    if (pending.current?.body !== body || pending.current.replyToId !== replyToId) {
      pending.current = { body, replyToId, id: crypto.randomUUID() };
    }
    setSending(true);
    try {
      await sendGroupMessage(groupId, {
        body,
        clientMessageId: pending.current.id,
        replyToId,
        mentionIds: others.filter((m) => body.includes(`@${m.displayName}`)).map((m) => m.id),
      });
      pending.current = null;
      setText('');
      setReplyTo(null);
      poller.current?.poke();
    } catch (error) {
      void toast.error((error as Error).message);
    } finally {
      setSending(false);
    }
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
  const isPinned = (id: string) => pinned?.some((item) => item.id === id);
  const pin = (id: string, value: boolean) =>
    pinGroupMessage(groupId, id, value).then(
      () => poller.current?.poke(),
      (error: Error) => void toast.error(error.message),
    );

  if (fatal) return <Alert type="error" showIcon message={fatal} />;

  return (
    <div className="chat-thread">
      <div className="groups__members">
        {members.map((member) => (
          <Tag key={member.id} color={member.accepted ? 'blue' : 'default'}>
            <Avatar size={18} src={member.avatarUrl ?? undefined}>{member.displayName.trim().split(' ').pop()?.[0]}</Avatar>{' '}
            {member.me ? 'Bạn' : member.displayName}
            {!member.accepted && ' (chờ chấp nhận)'}
          </Tag>
        ))}
      </div>
      <div className="groups__tools">
        <Button type="primary" icon={<UserPlus size={16} />} onClick={() => setInviting(true)}>
          Thêm thành viên
        </Button>
        <Popconfirm
          title="Rời nhóm này?"
          okText="Rời nhóm"
          cancelText="Hủy"
          onConfirm={() => leaveGroup(groupId).then(onLeft, (error: Error) => void toast.error(error.message))}
        >
          <Button danger>Rời nhóm</Button>
        </Popconfirm>
      </div>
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
        items={(pinned ?? []).map((item) => ({ id: item.id, seq: item.seq, text: `${item.senderName}: ${item.body.slice(0, 80) || item.file?.name}` }))}
        onUnpin={(id) => void pin(id, false)}
      />
      <div className="chat-messages" role="log" aria-label="Tin nhắn nhóm">
        {!loaded && <Spin />}
        {messages.map((message) => (
          <div
            key={message.seq}
            data-seq={message.seq}
            className={`chat-bubble${message.mine ? ' chat-bubble--mine' : ''}${message.mentionsMe ? ' groups__tagged' : ''}`}
          >
            <strong>{message.mine ? 'Bạn' : message.senderName}</strong>
            {message.replyTo && (
              <blockquote className="chat-quote" onClick={() => jumpTo(message.replyTo!.seq)}>
                <b>{message.replyTo.senderName}</b>
                {message.replyTo.excerpt.slice(0, 80)}
              </blockquote>
            )}
            {message.file && (
              <FileCard name={message.file.name} size={message.file.size} load={() => loadGroupFile(groupId, message.id)} />
            )}
            {message.body && <p>{withMentions(message)}</p>}
            <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString('vi-VN')}</time>
            <div className="chat-bubble__footer">
              <MessageActions
                onReply={() => setReplyTo(message)}
                pinned={isPinned(message.id)}
                onPin={() => void pin(message.id, !isPinned(message.id))}
              />
            </div>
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
      <div className="chat-composer__row">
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
            void send();
          }}
        />
        <Button type="primary" icon={<Send size={16} />} aria-label="Gửi tin nhắn" loading={sending} disabled={!text.trim()} onClick={() => void send()} />
      </div>
    </div>
  );
}
