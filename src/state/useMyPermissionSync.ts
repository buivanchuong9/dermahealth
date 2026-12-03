import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { getMyPermissions } from "../api/me";
import { ApiError } from "../api/apiErrors";
import { replaceOwnPermissions } from "./rolePermissionStore";

/** Độ trễ tối đa để một lần cấp/thu hồi quyền tới được người dùng đang mở app. */
const POLL_MS = 10_000;

/**
 * Giữ quyền của chính tài khoản đang đăng nhập luôn mới: định kỳ, khi quay lại
 * tab, khi chuyển trang và ngay khi một API trả 403.
 * Đặc tả API cho backend: docs/api-phan-quyen.md.
 */
export function useMyPermissionSync(userId: string | undefined) {
  const { pathname } = useLocation();
  const refresh = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let busy = false;
    let again = false;
    let unsupported = false;

    const load = async () => {
      if (unsupported) return;
      // Có yêu cầu mới khi đang tải: tải thêm một lượt để không dùng dữ liệu cũ.
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        const rows = await getMyPermissions();
        if (active) replaceOwnPermissions(rows);
      } catch (error) {
        // 404: backend chưa có API này, giữ cách phân quyền cũ.
        // Lỗi khác: giữ bộ quyền gần nhất, lượt sau thử lại.
        if (error instanceof ApiError && error.status === 404) unsupported = true;
      } finally {
        busy = false;
        if (again && active) {
          again = false;
          void load();
        }
      }
    };

    refresh.current = () => void load();
    const whenVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(whenVisible, POLL_MS);
    window.addEventListener("focus", whenVisible);
    window.addEventListener("dh:forbidden", whenVisible);
    void load();

    return () => {
      active = false;
      refresh.current = () => undefined;
      window.clearInterval(timer);
      window.removeEventListener("focus", whenVisible);
      window.removeEventListener("dh:forbidden", whenVisible);
    };
  }, [userId]);

  useEffect(() => {
    refresh.current();
  }, [pathname]);
}
