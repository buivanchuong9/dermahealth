import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Alert, App, Button, Input, Mentions, Popconfirm, Spin, Tag } from 'antd';
import { Send } from 'lucide-react';
import { browserEnvironment } from '../../../components/chat/browserEnvironment';
import { mergeBySeq } from '../../../components/chat/logic';
import { createPoller, type Poller } from '../../../components/chat/polling';
import { playNewMessageSound } from '../../../components/chat/sound';
import {
  getGroup,
  inviteMember,
  leaveGroup,
  listGroupMessages,
  markGroupRead,
  sendGroupMessage,
  type GroupMessage,
  type Member,
} from './api';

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
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const poller = useRef<Poller | null>(null);
  const end = useRef<HTMLDivElement>(null);
  // Kept until the server confirms, so a retry stores the message once.
  const pending = useRef<{ body: string; id: string } | null>(null);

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
    if (pending.current?.body !== body) pending.current = { body, id: crypto.randomUUID() };
    setSending(true);
    try {
      await sendGroupMessage(groupId, {
        body,
        clientMessageId: pending.current.id,
        mentionIds: others.filter((m) => body.includes(`@${m.displayName}`)).map((m) => m.id),
      });
      pending.current = null;
      setText('');
      poller.current?.poke();
    } catch (error) {
      void toast.error((error as Error).message);
    } finally {
      setSending(false);
    }
  };

  const invite = async () => {
    try {
      await inviteMember(groupId, email.trim());
      setEmail('');
      void toast.success('Đã gửi lời mời. Đồng nghiệp cần chấp nhận trong mục Nhóm nội bộ.');
      poller.current?.poke();
    } catch (error) {
      void toast.error((error as Error).message);
    }
  };

  if (fatal) return <Alert type="error" showIcon message={fatal} />;

  return (
    <div className="chat-thread">
      <div className="groups__members">
        {members.map((member) => (
          <Tag key={member.id} color={member.accepted ? 'blue' : 'default'}>
            {member.me ? 'Bạn' : member.displayName}
            {!member.accepted && ' (chờ chấp nhận)'}
          </Tag>
        ))}
      </div>
      <div className="groups__tools">
        <Input.Search
          type="email"
          placeholder="Mời đồng nghiệp bằng email"
          enterButton="Mời"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onSearch={() => email.trim() && void invite()}
        />
        <Popconfirm
          title="Rời nhóm này?"
          okText="Rời nhóm"
          cancelText="Hủy"
          onConfirm={() => leaveGroup(groupId).then(onLeft, (error: Error) => void toast.error(error.message))}
        >
          <Button danger>Rời nhóm</Button>
        </Popconfirm>
      </div>
      <div className="chat-messages" role="log" aria-label="Tin nhắn nhóm">
        {!loaded && <Spin />}
        {messages.map((message) => (
          <div
            key={message.seq}
            className={`chat-bubble${message.mine ? ' chat-bubble--mine' : ''}${message.mentionsMe ? ' groups__tagged' : ''}`}
          >
            <strong>{message.mine ? 'Bạn' : message.senderName}</strong>
            <p>{withMentions(message)}</p>
            <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString('vi-VN')}</time>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="chat-composer__row">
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
