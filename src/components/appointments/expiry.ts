import { useEffect, useState } from 'react';
import type { Appointment } from '../../domain/core/entities';

/** Quá giờ hẹn bao lâu thì lịch hết hạn. */
export const EXPIRE_AFTER_MS = 2 * 60 * 60 * 1000;

export const isExpired = (appointment: Appointment, now: number) =>
  !!appointment.startAt && now > Date.parse(appointment.startAt) + EXPIRE_AFTER_MS;

/** Giờ hiện tại, cập nhật mỗi phút để lịch tự hết hạn mà không phải tải lại trang. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
