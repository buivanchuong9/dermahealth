import { App, Avatar, Button, Drawer, Dropdown } from 'antd';
import { KeyRound, MoreHorizontal, UserPlus } from 'lucide-react';
import { removeMember, setMemberRole, type GroupDetail, type GroupRole, type Member } from './api';

const ROLE_NAME: Record<GroupRole, string> = { owner: 'Trưởng nhóm', deputy: 'Phó nhóm', member: 'Thành viên' };

interface Props {
  group: GroupDetail;
  open: boolean;
  onClose: () => void;
  onInvite: () => void;
  onChanged: () => void;
}

/** Member list. The server enforces every permission; this only hides what would be refused. */
export default function MembersDrawer({ group, open, onClose, onInvite, onChanged }: Props) {
  const { message: toast, modal } = App.useApp();
  const { id: groupId, myRole, members, maxMembers, maxDeputies } = group;
  const deputies = members.filter((m) => m.role === 'deputy').length;

  const confirm = (title: string, work: () => Promise<unknown>, danger = false) =>
    void modal.confirm({
      title,
      okText: 'Đồng ý',
      cancelText: 'Hủy',
      okButtonProps: { danger },
      onOk: () => work().then(onChanged, (error: Error) => void toast.error(error.message)),
    });

  const actions = (person: Member) => {
    if (person.me) return [];
    const items = [];
    if (myRole === 'owner' && person.accepted) {
      items.push(
        person.role === 'deputy'
          ? { key: 'demote', label: 'Gỡ phó nhóm', onClick: () => confirm(`Gỡ key bạc của ${person.displayName}?`, () => setMemberRole(groupId, person.id, 'member')) }
          : { key: 'promote', label: `Phân phó nhóm (${deputies}/${maxDeputies})`, disabled: deputies >= maxDeputies, onClick: () => confirm(`Trao key bạc cho ${person.displayName}?`, () => setMemberRole(groupId, person.id, 'deputy')) },
        { key: 'transfer', label: 'Chuyển quyền trưởng nhóm', onClick: () => confirm(`Chuyển key vàng cho ${person.displayName}? Bạn sẽ thành thành viên thường.`, () => setMemberRole(groupId, person.id, 'owner')) },
      );
    }
    if (myRole === 'owner' || (myRole === 'deputy' && person.role === 'member')) {
      const label = person.accepted ? 'Xóa khỏi nhóm' : 'Hủy lời mời';
      items.push({ key: 'remove', label, danger: true, onClick: () => confirm(`${label}: ${person.displayName}?`, () => removeMember(groupId, person.id), true) });
    }
    return items;
  };

  return (
    <Drawer title={`Thành viên (${members.length}/${maxMembers})`} open={open} onClose={onClose} size={380}>
      {myRole !== 'member' && (
        <Button type="primary" block icon={<UserPlus size={16} />} disabled={members.length >= maxMembers} onClick={onInvite}>
          Thêm thành viên
        </Button>
      )}
      {members.map((person) => {
        const items = actions(person);
        return (
          <div key={person.id} className="groups__member">
            <Avatar src={person.avatarUrl ?? undefined}>{person.displayName.trim().split(' ').pop()?.[0]}</Avatar>
            <span className="groups__member-name">
              <strong>{person.displayName}{person.me && ' (Bạn)'}</strong>
              <small>
                {person.role !== 'member' && <KeyRound size={14} className={`groups__key--${person.role}`} aria-hidden="true" />}
                {person.accepted ? ROLE_NAME[person.role] : 'Chờ chấp nhận'}
              </small>
            </span>
            {items.length > 0 && (
              <Dropdown menu={{ items }} trigger={['click']}>
                <Button type="text" icon={<MoreHorizontal size={18} />} aria-label={`Tùy chọn cho ${person.displayName}`} />
              </Dropdown>
            )}
          </div>
        );
      })}
    </Drawer>
  );
}
