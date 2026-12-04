// Server trả trạng thái dạng mã tiếng Anh. Mã chưa biết thì giữ nguyên để không dịch sai nghĩa.
const STATUS_LABEL: Record<string, string> = {
  active: 'Đang dùng',
  inactive: 'Không hoạt động',
  stopped: 'Đã ngừng',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
  draft: 'Bản nháp',
  pending: 'Đang chờ',
  in_progress: 'Đang thực hiện',
  preliminary: 'Kết quả sơ bộ',
  final: 'Kết quả chính thức',
  signed: 'Đã ký',
};

export const statusLabel = (status: string) => STATUS_LABEL[status.toLowerCase()] ?? status;
