// Còn ô nào đang ghi hoặc đang chuyển chữ: nút lưu phải chờ, nếu không sẽ mất phần cuối.
import { useSyncExternalStore } from "react";

let count = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  count += by;
  listeners.forEach((listener) => listener());
};

/** Trả về hàm gỡ dấu. */
export function markPending() {
  change(1);
  return () => change(-1);
}

export const useDictationPending = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count > 0,
  );
