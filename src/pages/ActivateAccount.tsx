import { activateInvitation } from '../api/auth';
import TokenPasswordPage from './TokenPasswordPage';

export default function ActivateAccount() {
  return (
    <TokenPasswordPage
      title="Kích hoạt tài khoản"
      description="Đặt mật khẩu để kích hoạt tài khoản được mời."
      submitLabel="Kích hoạt tài khoản"
      successMessage="Tài khoản đã được kích hoạt. Bạn có thể đăng nhập."
      invalidLinkMessage="Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng nhờ quản trị viên gửi lại lời mời."
      onSubmit={(token, password) => activateInvitation({ token, password })}
    />
  );
}
