import { useLocation, useNavigate } from "react-router-dom";

/**
 * Trang Phòng khám có hai bản: trong app (/app/clinic) và công khai cho khách.
 * Khách bấm vào chức năng cần tài khoản thì sang đăng nhập, xong quay lại đúng chỗ đó.
 */
export function useGuest() {
  const guest = !useLocation().pathname.startsWith("/app");
  const navigate = useNavigate();
  const open = (path: string) => {
    if (!guest) return navigate(path);
    try {
      sessionStorage.setItem("dermahealth:returnTo", path);
    } catch {
      // không lưu được thì đăng nhập xong vào trang mặc định
    }
    navigate("/login");
  };
  return { guest, open };
}
