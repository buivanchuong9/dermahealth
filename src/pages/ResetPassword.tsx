import { resetPassword } from '../api/auth';
import TokenPasswordPage from './TokenPasswordPage';

export default function ResetPassword() {
  return (
    <TokenPasswordPage
      title="Đặt lại mật khẩu"
      description="Nhập mật khẩu mới cho tài khoản của bạn. Sau khi đổi, bạn cần đăng nhập lại."
      submitLabel="Đặt lại mật khẩu"
      successMessage="Mật khẩu đã được đặt lại. Vui lòng đăng nhập lại."
      invalidLinkMessage="Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới."
      onSubmit={(token, newPassword) => resetPassword({ token, newPassword })}
    />
  );
}
