import { useEffect, useState, type ReactNode } from 'react';
import { Button, Image, Input, Spin } from 'antd';
import { ChevronDown, ChevronRight, FileText, Image as ImageIcon, Link2, Search } from 'lucide-react';
import FileCard from '../../../components/chat/FileCard';
import { loadGroupFile, type GroupMessage } from './api';
import { plain } from './prefs';

const LINK = /https?:\/\/[^\s<>"']+/g;

/** A protected picture, fetched with the session and kept in memory while shown. */
function Photo({ groupId, message }: { groupId: string; message: GroupMessage }) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let created: string | undefined;
    loadGroupFile(groupId, message.id).then(
      (blob) => {
        if (active) setUrl((created = URL.createObjectURL(blob)));
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [groupId, message.id]);

  if (failed) return <span className="groups__photo">Lỗi ảnh</span>;
  if (!url) return <span className="groups__photo"><Spin size="small" /></span>;
  return <Image className="groups__photo" width={88} height={88} src={url} alt={message.file?.name} />;
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="groups__info-row" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {icon}
        <span>{title}</span>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {open && <div className="groups__info-body">{children}</div>}
    </>
  );
}

interface Props {
  groupId: string;
  /** Only what the thread has loaded: the server has no search or media list. */
  messages: GroupMessage[];
  hasOlder: boolean;
  onLoadOlder: () => Promise<unknown>;
  onJump: (seq: number) => void;
}

/** Ảnh, tệp, link và tìm tin nhắn trong nhóm. */
export default function GroupLibrary({ groupId, messages, hasOlder, onLoadOlder, onJump }: Props) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const newest = [...messages].reverse();
  const photos = newest.filter((m) => m.file?.mime.startsWith('image/'));
  const files = newest.filter((m) => m.file && !m.file.mime.startsWith('image/'));
  const links = newest.flatMap((m) => (m.body.match(LINK) ?? []).map((url, index) => ({ key: `${m.id}-${index}`, url, message: m })));
  const needle = plain(query.trim());
  const found = needle ? newest.filter((m) => plain(`${m.body} ${m.file?.name ?? ''}`).includes(needle)) : [];

  const older = hasOlder && (
    <Button
      type="link"
      size="small"
      loading={loading}
      onClick={() => {
        setLoading(true);
        void onLoadOlder().finally(() => setLoading(false));
      }}
    >
      Tải thêm tin cũ
    </Button>
  );
  const empty = (text: string) => <small>{text}{hasOlder && ' trong các tin đã tải'}</small>;

  return (
    <>
      <Section icon={<ImageIcon size={18} />} title="Ảnh">
        {photos.length === 0 && empty('Chưa có ảnh')}
        <Image.PreviewGroup>
          <div className="groups__photos">
            {photos.map((m) => <Photo key={m.id} groupId={groupId} message={m} />)}
          </div>
        </Image.PreviewGroup>
        {older}
      </Section>
      <Section icon={<FileText size={18} />} title="Tệp">
        {files.length === 0 && empty('Chưa có tệp')}
        {files.map((m) => (
          <FileCard key={m.id} name={m.file!.name} size={m.file!.size} load={() => loadGroupFile(groupId, m.id)} />
        ))}
        {older}
      </Section>
      <Section icon={<Link2 size={18} />} title="Link">
        {links.length === 0 && empty('Chưa có link')}
        {links.map((link) => (
          <div key={link.key} className="groups__result">
            <a href={link.url} target="_blank" rel="noopener noreferrer">{link.url}</a>
            <small>{link.message.senderName} · {new Date(link.message.createdAt).toLocaleDateString('vi-VN')}</small>
          </div>
        ))}
        {older}
      </Section>
      <Section icon={<Search size={18} />} title="Tìm tin nhắn">
        <Input allowClear placeholder="Nhập từ khóa" aria-label="Tìm tin nhắn" value={query} onChange={(event) => setQuery(event.target.value)} />
        {needle && found.length === 0 && empty('Không tìm thấy')}
        {found.map((m) => (
          <button key={m.id} type="button" className="groups__result" onClick={() => onJump(m.seq)}>
            <span>{m.body || m.file?.name}</span>
            <small>{m.senderName} · {new Date(m.createdAt).toLocaleString('vi-VN')}</small>
          </button>
        ))}
        {older}
      </Section>
    </>
  );
}
