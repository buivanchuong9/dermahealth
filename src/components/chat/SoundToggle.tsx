import { useState } from 'react';
import { Switch, Typography } from 'antd';
import { playNewMessageSound, setSoundEnabled, soundEnabled } from './sound';
import {
  askNotificationPermission,
  notificationPermission,
  notificationsSupported,
  previewEnabled,
  setPreviewEnabled,
} from '../../features/attention/systemNotify';

export default function SoundToggle() {
  const [on, setOn] = useState(soundEnabled);
  const [permission, setPermission] = useState(notificationPermission);
  const [preview, setPreview] = useState(previewEnabled);
  return (
    <>
      <div>
        <label>
          <Switch
            size="small"
            checked={on}
            onChange={(next) => {
              setSoundEnabled(next);
              setOn(next);
              // Lets the user hear what they just switched on.
              if (next) playNewMessageSound();
            }}
          />{' '}
          Âm báo tin mới
        </label>
      </div>
      {notificationsSupported() && (
        <div style={{ marginTop: 8 }}>
          <label>
            <Switch
              size="small"
              checked={permission === 'granted'}
              disabled={permission === 'denied'}
              onChange={(next) => {
                if (next) void askNotificationPermission().then(setPermission);
              }}
            />{' '}
            Thông báo trên màn hình khi tab ở nền
          </label>
          <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 12 }}>
            {permission === 'denied'
              ? 'Trình duyệt đang chặn thông báo. Hãy cho phép trong cài đặt trang web rồi tải lại trang.'
              : 'Chỉ cho biết có tin hoặc cuộc gọi đến, không hiện nội dung. Để tắt, đổi trong cài đặt trình duyệt.'}
          </Typography.Paragraph>
          <div style={{ marginTop: 8 }}>
            <label>
              <Switch
                size="small"
                checked={preview}
                onChange={(next) => {
                  setPreviewEnabled(next);
                  setPreview(next);
                }}
              />{' '}
              Hiện tên người gửi và nội dung trong thông báo
            </label>
          </div>
        </div>
      )}
    </>
  );
}
