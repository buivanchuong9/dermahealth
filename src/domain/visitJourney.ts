// Nội dung hiển thị cho trang Tiến trình khám của bệnh nhân.
// Trạng thái và các bước lấy từ phiếu khám (`/api/v1/visits`); ở đây chỉ có câu chữ và cách chọn lượt.
// Không nhập lớp API để module này chạy được trong test.
import type { StepKey } from "./visitSheet.ts";

export type Tone = "info" | "active" | "waiting" | "success" | "muted" | "warning";

export const STATUS_HEADLINE: Record<string, { title: string; message: string; tone: Tone }> = {
  confirmed: { title: "Đã đặt lịch", message: "Đến phòng khám và đưa mã QR cho lễ tân để check-in.", tone: "info" },
  waiting: { title: "Đang chờ khám", message: "Bạn đã check-in. Ngồi chờ trước phòng và đợi được gọi.", tone: "waiting" },
  in_exam: { title: "Đang khám", message: "Bác sĩ đang thăm khám cho bạn.", tone: "active" },
  awaiting_sample: { title: "Chờ lấy mẫu", message: "Bác sĩ đã chỉ định xét nghiệm. Mời bạn đến nơi lấy mẫu.", tone: "waiting" },
  awaiting_results: { title: "Chờ kết quả", message: "Mẫu đã được lấy. Vui lòng chờ phòng xét nghiệm trả kết quả.", tone: "waiting" },
  results_ready: { title: "Đã có kết quả", message: "Bạn sẽ được gọi lại ngay sau người đang khám.", tone: "active" },
  awaiting_signature: { title: "Chờ bác sĩ ký", message: "Đã có chẩn đoán. Phiếu sẽ hoàn tất khi bác sĩ ký.", tone: "active" },
  closed: { title: "Đã khám xong", message: "Phiếu khám đã được ký. Xem chẩn đoán và đơn thuốc bên dưới.", tone: "success" },
  cancelled: { title: "Lịch đã hủy", message: "Lượt khám này không diễn ra.", tone: "muted" },
  no_show: { title: "Không đến khám", message: "Bạn chưa check-in trong ca khám. Hãy đặt lịch mới nếu vẫn cần khám.", tone: "warning" },
};

/** Việc bệnh nhân cần làm, chỉ hiện ở bước đang diễn ra. */
export const STEP_TODO: Record<StepKey, string[]> = {
  check_in: [
    "Đến đúng giờ, muộn từ 10 phút sẽ bị lùi lượt",
    "Mang theo CCCD, thẻ bảo hiểm và đơn thuốc đang dùng",
    "Không trang điểm vùng da cần khám",
  ],
  exam: ["Mô tả triệu chứng: vị trí, bắt đầu từ khi nào, có ngứa, đau, rát không", "Cho bác sĩ biết thuốc, mỹ phẩm đang dùng và dị ứng"],
  test_order: ["Hỏi bác sĩ nếu chưa rõ vì sao cần xét nghiệm"],
  sample: ["Đến phòng lấy mẫu và đưa mã QR của phiếu"],
  result: ["Ở lại khu vực chờ, trang này tự cập nhật khi có kết quả"],
  diagnosis: ["Hỏi bác sĩ về nguyên nhân và những điều cần tránh"],
  prescription: ["Nghe và ghi lại cách dùng, thời gian dùng thuốc"],
  signature: ["Chờ bác sĩ ký, sau đó bạn xem và in được phiếu"],
};

/**
 * Lượt mở sẵn khi vào trang: lịch chưa kết thúc gần thời điểm hiện tại nhất,
 * không có thì lịch mới nhất.
 */
export function pickDefaultVisit<T extends { status: string; startAt?: string }>(
  items: T[],
  now: number,
): T | undefined {
  const time = (item: T) => Date.parse(item.startAt ?? "") || 0;
  const open = items.filter((item) => item.status === "upcoming");
  if (open.length) {
    return open.sort((a, b) => Math.abs(time(a) - now) - Math.abs(time(b) - now))[0];
  }
  return [...items].sort((a, b) => time(b) - time(a))[0];
}

/**
 * Chu kỳ làm mới phiếu: 5 giây khi lượt khám đang diễn ra hoặc sắp tới giờ (trong 12 giờ),
 * còn lại 60 giây để khỏi gọi máy chủ liên tục.
 */
export function refreshInterval(visit: { status: string; startAt: string }, now: number): number {
  const finished = ["closed", "cancelled", "no_show"].includes(visit.status);
  const farAway = visit.status === "confirmed" && Math.abs(Date.parse(visit.startAt) - now) > 12 * 3_600_000;
  return finished || farAway ? 60_000 : 5_000;
}
