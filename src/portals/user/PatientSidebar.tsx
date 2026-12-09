import { useState } from 'react';
import { CalendarClock, CalendarPlus, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import NavBadge from '../../components/chat/NavBadge';
import { useAppState } from '../../state/useAppState';
import { useStore } from '../../state/useStore';
import { appointmentRepository } from '../../domain/repositories';
import { useCan } from '../../security/useCan';
import type { NavItem } from '../../shared/navigation';
import { isExpired, useNow } from '../../components/appointments/expiry';
import './patientSidebar.css';

/** Các nhóm cách nhau bằng khoảng trống; mục không thuộc nhóm nào nằm ở đáy cột. */
const GROUPS = [
  ['/app/dashboard', '/app/clinic'],
  ['/app/messages', '/app/appointments', '/app/journey', '/app/care'],
  ['/app/records', '/app/progress', '/app/ai-analysis'],
];
const COLLAPSE_KEY = 'dermahealth:ui:sidebarCollapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

interface Props {
  /** Chỉ gồm các mục người dùng còn quyền. */
  items: NavItem[];
  isActive: (key: string) => boolean;
  go: (key: string) => void;
}

export default function PatientSidebar({ items, isActive, go }: Props) {
  const { currentPatient, currentUser } = useAppState();
  const canBook = useCan('appointment.book');
  const appointments = useStore(appointmentRepository);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const mine = appointments.filter((a) => a.patientId === currentPatient?.id && a.status === 'upcoming');
  // date/time là chuỗi để hiển thị, nên so sánh và sắp xếp theo startAt.
  // Lịch quá hạn thì bỏ qua để lịch tiếp theo lên thay.
  const now = useNow();
  const next = mine
    .filter((a) => a.startAt && !isExpired(a, now))
    .sort((a, b) => Date.parse(a.startAt!) - Date.parse(b.startAt!));
  // Không còn quyền xem lịch hẹn thì cũng không hiện thẻ và nút đặt lịch.
  const seesAppointments = items.some((item) => item.key === '/app/appointments');

  const toggle = () => {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    } catch {
      // không lưu được thì chỉ giữ trong phiên này
    }
  };

  const link = (item: NavItem) => (
    <button
      key={item.key}
      type="button"
      className="patient-nav__link"
      aria-current={isActive(item.key) ? 'page' : undefined}
      aria-label={item.label}
      title={collapsed ? item.label : undefined}
      onClick={() => go(item.key)}
    >
      <item.icon size={18} />
      <span className="patient-nav__text">{item.label}</span>
      {item.unread && <NavBadge label={item.label} load={item.unread} here={isActive(item.key)} />}
      {item.key === '/app/appointments' && next.length > 0 && <em>{next.length}</em>}
    </button>
  );

  const grouped = new Set(GROUPS.flat());
  const rest = items.filter((item) => !grouped.has(item.key));
  const upcoming = next[0];

  return (
    <nav className={`patient-nav${collapsed ? ' patient-nav--collapsed' : ''}`} aria-label="Điều hướng chính">
      {currentPatient && (
        <div className="patient-nav__hello">
          {currentUser.avatarUrl
            ? <img src={currentUser.avatarUrl} alt="" />
            : <span aria-hidden>{currentPatient.name?.charAt(0).toUpperCase()}</span>}
          <div className="patient-nav__text">
            <strong>{currentPatient.name}</strong>
            {currentPatient.code && <small>{currentPatient.code}</small>}
          </div>
        </div>
      )}

      {/* Chỉ phần giữa cuộn; tên ở trên và hàng icon ở dưới luôn đứng yên */}
      <div className="patient-nav__scroll">
        {GROUPS.map((keys) => {
          const shown = keys.flatMap((key) => items.filter((item) => item.key === key));
          if (!shown.length) return null;
          return <div key={keys[0]} className="patient-nav__items">{shown.map(link)}</div>;
        })}

        <div className="patient-nav__foot">
          {/* Thẻ ảnh gộp lịch sắp tới và nút đặt lịch */}
          {seesAppointments && (
            <div className="patient-nav__card">
              <img src={encodeURI('/anh LOGIN 2.jpg')} alt="" />
              <button
                type="button"
                className="patient-nav__next"
                onClick={() => go(upcoming ? `/app/journey?visit=${upcoming.id}` : '/app/appointments')}
              >
                <small><CalendarClock size={13} /> {upcoming ? 'Lịch sắp tới' : 'Da có gì lạ?'}</small>
                <b>{upcoming ? `${upcoming.date} · ${upcoming.time}` : 'Chưa có lịch hẹn'}</b>
              </button>
              {canBook && (
                <button type="button" className="patient-nav__book" aria-label="Đặt lịch khám" title="Đặt lịch khám" onClick={() => go('/app/appointments')}>
                  <CalendarPlus size={17} />
                  <span className="patient-nav__text">Đặt lịch khám</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="patient-nav__tools">
        {rest.map((item) => (
          <button key={item.key} type="button" aria-label={item.label} title={item.label} aria-current={isActive(item.key) ? 'page' : undefined} onClick={() => go(item.key)}>
            <item.icon size={18} />
          </button>
        ))}
        <button type="button" aria-expanded={!collapsed} aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'} title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'} onClick={toggle}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
    </nav>
  );
}
