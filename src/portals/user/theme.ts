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
};
