import { useState, type ReactNode } from 'react';
import { App, Button, Drawer, Input, Modal, Popconfirm } from 'antd';
import { Bell, BellOff, Camera, ChevronDown, ChevronRight, LogOut, Pencil, Pin, PinOff, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { PinnedItem } from '../../../components/chat/PinnedBar';
import { renameGroup, type GroupDetail } from './api';
import GroupAvatar from './GroupAvatar';
import MembersList from './MembersList';
import { togglePref, usePrefIds } from './prefs';

interface Props {
  group: GroupDetail;
  open: boolean;
  pinned: PinnedItem[];
  onClose: () => void;
  onChangeAvatar: () => void;
  onChanged: () => void;
  onOpenDirect: (id: string) => void;
  onInvite: () => void;
  onJump: (seq: number) => void;
  onUnpin: (id: string) => void;
  onLeave: () => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  /** Ảnh, tệp, link, tìm tin nhắn. */
  children?: ReactNode;
}

/** Bảng thông tin nhóm. The server enforces every permission; this only hides what would be refused. */
export default function GroupInfoDrawer({ group, open, pinned, onClose, onChangeAvatar, onChanged, onOpenDirect, onInvite, onJump, onUnpin, onLeave, onDelete, children }: Props) {
  const { id, direct, myRole, members, maxMembers } = group;
  const muted = usePrefIds('muted').has(id);
  const onTop = usePrefIds('pinned').has(id);
  const canManage = !direct && myRole !== 'member';
  const [showMembers, setShowMembers] = useState(false);
  const { message: toast } = App.useApp();
  /** Tên đang nhập; null là không mở hộp đổi tên. */
  const [newName, setNewName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const rename = async () => {
    const name = newName?.trim();
    if (!name || saving) return;
    if (name === group.name) return setNewName(null);
    setSaving(true);
    try {
      await renameGroup(id, name);
      setNewName(null);
      onChanged();
    } catch (error) {
      // 404, 405, 501: máy chủ chưa có API, câu lỗi gốc không giúp gì cho người dùng.
      const { status, message } = error as { status?: number; message: string };
      void toast.error([404, 405, 501].includes(status ?? 0) ? 'Chưa đổi được tên nhóm.' : message);
    } finally {
      setSaving(false);
    }
  };
  const joined = members.filter((m) => m.accepted).length;
  const pending = members.length - joined;

  return (
    <Drawer title={direct ? 'Thông tin trò chuyện' : 'Thông tin nhóm'} open={open} onClose={onClose} size={340}>
      <div className="groups__info-top">
        <GroupAvatar name={group.name} src={group.avatarUrl} direct={direct} size={72} />
        <div className="groups__info-name">
          <strong>{group.name}</strong>
          {canManage && (
            <Button type="text" size="small" icon={<Pencil size={14} />} aria-label="Đổi tên nhóm" title="Đổi tên nhóm" onClick={() => setNewName(group.name)} />
          )}
        </div>
        <div className="groups__tools">
          <Button icon={muted ? <Bell size={16} /> : <BellOff size={16} />} onClick={() => togglePref('muted', id)}>
            {muted ? 'Bật âm' : 'Tắt âm'}
          </Button>
          <Button icon={onTop ? <PinOff size={16} /> : <Pin size={16} />} onClick={() => togglePref('pinned', id)}>
            {onTop ? 'Bỏ ghim nhóm' : 'Ghim nhóm'}
          </Button>
        </div>
        {canManage && (
          <div className="groups__tools">
            <Button icon={<Camera size={16} />} onClick={onChangeAvatar}>Đổi ảnh</Button>
            <Button icon={<UserPlus size={16} />} disabled={members.length >= maxMembers} onClick={onInvite}>Thêm thành viên</Button>
          </div>
        )}
      </div>

      {!direct && (
        <>
          <button type="button" className="groups__info-row" aria-expanded={showMembers} onClick={() => setShowMembers((value) => !value)}>
            <Users size={18} />
            <span>Thành viên ({joined}/{maxMembers}){pending > 0 && ` · ${pending} đang chờ`}</span>
            {showMembers ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          {showMembers && <MembersList group={group} onChanged={onChanged} onOpenDirect={onOpenDirect} />}
        </>
      )}

      <section className="groups__info-section">
        <h4><Pin size={16} /> Tin đã ghim ({pinned.length})</h4>
        {pinned.length === 0 && <small>Chưa ghim tin nào</small>}
        {pinned.map((item) => (
          <div key={item.id} className="groups__info-pin">
            <button type="button" onClick={() => onJump(item.seq)}>{item.text}</button>
            <Button type="text" size="small" icon={<X size={14} />} aria-label="Bỏ ghim" title="Bỏ ghim" onClick={() => onUnpin(item.id)} />
          </div>
        ))}
      </section>

      {children}

      <Modal
        title="Đổi tên nhóm"
        open={newName !== null}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={saving}
        okButtonProps={{ disabled: !newName?.trim() }}
        onOk={() => void rename()}
        onCancel={() => setNewName(null)}
        destroyOnHidden
      >
        <Input autoFocus aria-label="Tên nhóm" maxLength={80} value={newName ?? ''} onChange={(event) => setNewName(event.target.value)} onPressEnter={() => void rename()} />
      </Modal>

      {!direct && (
        <>
          <Popconfirm title="Rời nhóm này?" okText="Rời nhóm" cancelText="Hủy" onConfirm={onLeave}>
            <button type="button" className="groups__info-row groups__info-row--danger">
              <LogOut size={18} />
              <span>Rời nhóm</span>
            </button>
          </Popconfirm>
          {myRole === 'owner' && (
            <Popconfirm
              title="Xoá cuộc trò chuyện nhóm?"
              description="Nhóm và toàn bộ tin nhắn sẽ mất với mọi thành viên."
              okText="Xoá"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
              onConfirm={onDelete}
            >
              <button type="button" className="groups__info-row groups__info-row--danger">
                <Trash2 size={18} />
                <span>Xoá nhóm</span>
              </button>
            </Popconfirm>
          )}
        </>
      )}
    </Drawer>
  );
}
