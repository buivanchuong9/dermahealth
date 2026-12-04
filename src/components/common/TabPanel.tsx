import type { ReactNode } from 'react';
import './TabPanel.css';

export interface TabPanelItem {
  key: string;
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}

interface TabPanelProps {
  items: TabPanelItem[];
  activeKey: string;
  onChange: (key: string) => void;
}

// Dải tab nền nhạt, tab đang chọn màu trắng nổi lên; cùng kiểu với tab chi tiết trong bệnh án.
export function TabPanel({ items, activeKey, onChange }: TabPanelProps) {
  return (
    <div>
      <div className="tab-strip" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4, padding: 4, marginBottom: 12, background: '#edf1f6' }}>
        {items.map((item) => {
          const active = item.key === activeKey;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 18px',
                border: 'none',
                background: active ? 'var(--surface-card)' : 'transparent',
                boxShadow: active ? '0 1px 4px rgba(23, 74, 124, 0.15)' : 'none',
                color: active ? 'var(--medical-blue-700)' : 'var(--text-secondary)',
                fontWeight: active ? 600 : 500,
                fontSize: 14,
                cursor: 'pointer',
                transition: 'background-color 0.15s, color 0.15s',
              }}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </div>
      <div>
        {items.find((item) => item.key === activeKey)?.children}
      </div>
    </div>
  );
}
