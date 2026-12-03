import { useEffect, useState } from 'react';
import { listAppointments } from '../../api/appointments';
import { listPractitioners } from '../../api/clinical';

export interface ChatDoctor {
  name: string;
}

/**
 * Bác sĩ của lịch hẹn gần nhất (bỏ lịch đã hủy/lỡ). Không có thì trả về `null`,
 * không tự chọn một bác sĩ bất kỳ.
 */
export function useChatDoctor(enabled: boolean) {
  const [doctor, setDoctor] = useState<ChatDoctor | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    Promise.all([listAppointments(), listPractitioners()])
      .then(([appointments, practitioners]) => {
        const latest = appointments
          .filter((item) => !/cancel|miss/i.test(item.status))
          .sort((a, b) => Date.parse(b.startAt ?? '') - Date.parse(a.startAt ?? ''))
          .map((item) => practitioners.find((p) => p.id === item.doctorId))
          .find(Boolean);
        if (active && latest) setDoctor({ name: latest.name });
      })
      // Lỗi tải thì hiện tên chung "Bác sĩ", khung chat vẫn dùng được.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enabled]);

  return doctor;
}
