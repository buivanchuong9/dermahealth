import { useEffect, useState } from 'react';
import { App, Avatar, Checkbox, Empty, Input, Modal, Spin } from 'antd';
import { inviteMember, listCandidates, type Candidate } from './api';

/** Bỏ dấu tiếng Việt để gõ "ha" vẫn ra "Hà". */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** Mount only while open, so the list is fresh each time. */
export default function InviteModal({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const { message: toast } = App.useApp();
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listCandidates(groupId).then(
      (list) => active && setPeople(list),
      (error: Error) => {
        if (!active) return;
        setPeople([]);
        void toast.error(error.message);
      },
    );
    return () => {
      active = false;
    };
  }, [groupId, toast]);

  const needle = plain(query.trim());
  const shown = (people ?? []).filter((p) => plain(`${p.displayName} ${p.email}`).includes(needle));

  const invite = async () => {
    setBusy(true);
    const chosen = (people ?? []).filter((p) => picked.includes(p.id));
    const results = await Promise.allSettled(chosen.map((p) => inviteMember(groupId, p.email)));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) void toast.error((failed.reason as Error).message);
    else void toast.success('Đã gửi lời mời. Đồng nghiệp cần chấp nhận trong mục Nhóm nội bộ.');
    onClose();
  };

  return (
    <Modal
      title="Thêm thành viên"
      open
      okText={picked.length ? `Mời (${picked.length})` : 'Mời'}
      cancelText="Hủy"
      confirmLoading={busy}
      okButtonProps={{ disabled: picked.length === 0 }}
      onOk={() => void invite()}
      onCancel={onClose}
    >
      <Input.Search
        autoFocus
        allowClear
        placeholder="Tìm theo tên hoặc email"
        aria-label="Tìm đồng nghiệp"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Checkbox.Group className="groups__picker" value={picked} onChange={(values) => setPicked(values as string[])}>
        {people === null && <Spin />}
        {people !== null && shown.length === 0 && <Empty description="Không còn ai phù hợp để mời" />}
        {shown.map((person) => (
          <Checkbox key={person.id} value={person.id} className="groups__person">
            <Avatar src={person.avatarUrl ?? undefined}>{person.displayName.trim().split(' ').pop()?.[0]}</Avatar>
            <span>
              <strong>{person.displayName}</strong>
              <small>{person.email}</small>
            </span>
          </Checkbox>
        ))}
      </Checkbox.Group>
    </Modal>
  );
}
