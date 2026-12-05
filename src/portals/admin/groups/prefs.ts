import { useSyncExternalStore } from 'react';

// Ghim nhóm và tắt âm: server chưa lưu, nên chỉ nhớ trên trình duyệt này, riêng theo tài khoản.
export type GroupPref = 'pinned' | 'muted';

let owner = '';
/** Gọi khi biết ai đang đăng nhập, trước khi các màn hình đọc lựa chọn. */
export const setPrefOwner = (userId: string) => {
  owner = userId;
};
const key = (pref: GroupPref) => `groups.${pref}.${owner}`;
const listeners = new Set<() => void>();

const raw = (pref: GroupPref) => {
  try {
    return localStorage.getItem(key(pref)) ?? '';
  } catch {
    return '';
  }
};

export const hasPref = (pref: GroupPref, groupId: string) => raw(pref).split(',').includes(groupId);

export function togglePref(pref: GroupPref, groupId: string): void {
  const ids = raw(pref).split(',').filter(Boolean);
  const next = ids.includes(groupId) ? ids.filter((id) => id !== groupId) : [...ids, groupId];
  try {
    localStorage.setItem(key(pref), next.join(','));
  } catch {
    // Private mode: the choice cannot be kept.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The chosen group ids; the component re-renders when they change. */
export function usePrefIds(pref: GroupPref): ReadonlySet<string> {
  const value = useSyncExternalStore(subscribe, () => raw(pref));
  return new Set(value.split(',').filter(Boolean));
}

/** Bỏ dấu tiếng Việt để gõ "ha" vẫn ra "Hà". */
export const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
