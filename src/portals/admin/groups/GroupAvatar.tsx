import { Avatar } from 'antd';
import { Users } from 'lucide-react';

/** A group shows its picture or a people icon; a person shows a picture or an initial. */
export default function GroupAvatar({ name, src, direct, size = 36 }: { name: string; src?: string | null; direct?: boolean; size?: number }) {
  return (
    <Avatar size={size} src={src ?? undefined} alt={name} icon={direct ? undefined : <Users size={size / 2} />}>
      {direct ? name.trim().split(' ').pop()?.[0] : undefined}
    </Avatar>
  );
}
