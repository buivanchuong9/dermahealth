import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../api/apiErrors";
import type { VisitStatus } from "../../api/visit";

export const VISIT_STATUS: Record<VisitStatus, { label: string; color: string }> = {
  confirmed: { label: "Đã xác nhận", color: "blue" },
  cancelled: { label: "Đã hủy", color: "default" },
  no_show: { label: "Không đến", color: "orange" },
  waiting: { label: "Chờ khám", color: "cyan" },
  in_exam: { label: "Đang khám", color: "processing" },
  awaiting_sample: { label: "Chờ lấy mẫu", color: "purple" },
  awaiting_results: { label: "Chờ kết quả", color: "purple" },
  results_ready: { label: "Đã có kết quả", color: "geekblue" },
  awaiting_signature: { label: "Chờ ký", color: "magenta" },
  closed: { label: "Đã xong", color: "green" },
};

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

/** Hôm nay theo giờ máy, dạng YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA").format(new Date());

export const errorText = (error: unknown) => {
  // A 404 for missing data carries its own reason (e.g. "Mã QR không đúng."); keep it.
  if (
    error instanceof ApiError &&
    (error.status === 501 || (error.status === 404 && (!error.code || error.code === "ROUTE_NOT_FOUND")))
  ) {
    return "Máy chủ chưa có API này hoặc không tìm thấy dữ liệu.";
  }
  return error instanceof Error ? error.message : "Không tải được dữ liệu.";
};

/** Tải dữ liệu và làm mới định kỳ. `load` phải ổn định (useCallback). */
export function usePolled<T>(load: () => Promise<T>, intervalMs = 10_000) {
  const [state, setState] = useState<{ source?: () => Promise<T>; data?: T; error?: string }>({});
  const reload = useCallback(
    () =>
      load().then(
        (data) => setState({ source: load, data }),
        (error: unknown) =>
          setState((previous) => ({
            source: load,
            data: previous.source === load ? previous.data : undefined,
            error: errorText(error),
          })),
      ),
    [load],
  );
  useEffect(() => {
    void reload();
    // Tab bị ẩn thì không gọi; quay lại tab thì cập nhật ngay, không chờ hết chu kỳ.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [reload, intervalMs]);
  const current = state.source === load;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: !current,
    reload,
    setData: (data: T) => setState({ source: load, data }),
  };
}
