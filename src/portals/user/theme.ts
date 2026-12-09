// Theme of the user portal. Starts as the shared theme; override tokens here to diverge.
import type { ThemeConfig } from 'antd';
import { antdTheme } from '../../theme/antdTheme';

export const theme: ThemeConfig = {
  ...antdTheme,
  token: {
    ...antdTheme.token,
    fontFamily: "'Source Sans 3', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    // Source Sans 3 trông nhỏ hơn Be Vietnam Pro ở cùng cỡ.
    fontSize: 15,
    colorTextBase: '#111111',
    colorTextSecondary: '#3f3f46',
    colorTextTertiary: '#5f6368',
  },
  components: {
    ...antdTheme.components,
    // Nút dạng viên thuốc, màu xanh hệ thống.
    Button: {
      ...antdTheme.components?.Button,
      borderRadius: 999,
      borderRadiusSM: 999,
      borderRadiusLG: 999,
      controlHeight: 42,
      controlHeightSM: 32,
      controlHeightLG: 48,
      paddingInline: 22,
      colorPrimary: '#1e5e9e',
      colorPrimaryHover: '#2878c8',
      colorPrimaryActive: '#174a7c',
      defaultColor: '#174a7c',
      defaultBorderColor: '#bdddf5',
      defaultHoverColor: '#174a7c',
      defaultHoverBg: '#f4f9fd',
      defaultHoverBorderColor: '#1e5e9e',
      defaultActiveColor: '#174a7c',
      defaultActiveBg: '#e7f2fb',
      defaultActiveBorderColor: '#174a7c',
    },
  },
};
