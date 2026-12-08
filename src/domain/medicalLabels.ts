/**
 * Nhãn tiếng Việt cho các mã server trả về trong hồ sơ bệnh án.
 * Thêm mã mới ở đây, không dịch rải rác trong component.
 * Mã chưa biết được giữ nguyên: thà hiện mã còn hơn dịch sai thông tin y tế.
 */

export const ALLERGY_SEVERITY_LABELS: Record<string, string> = {
  mild: 'Nhẹ',
  moderate: 'Trung bình',
  severe: 'Nặng',
  life_threatening: 'Đe dọa tính mạng',
};

export const PROBLEM_SEVERITY_LABELS: Record<string, string> = {
  mild: 'Nhẹ',
  moderate: 'Trung bình',
  severe: 'Nặng',
  critical: 'Nguy kịch',
};

const MEDICATION_STATUS_LABELS: Record<string, string> = {
  active: 'Đang dùng',
  stopped: 'Đã ngừng',
  completed: 'Đã dùng xong',
  cancelled: 'Đã hủy',
};

const RECORD_STATUS_LABELS: Record<string, string> = {
  active: 'Đang hiệu lực',
  draft: 'Bản nháp',
  pending: 'Đang chờ',
  in_progress: 'Đang thực hiện',
  preliminary: 'Kết quả sơ bộ',
  final: 'Kết quả chính thức',
  completed: 'Hoàn tất',
  signed: 'Đã ký',
  cancelled: 'Đã hủy',
};

const lookup = (labels: Record<string, string>, code: string) => labels[code.toLowerCase()] ?? code;

export const severityLabel = (code: string) => lookup({ ...PROBLEM_SEVERITY_LABELS, ...ALLERGY_SEVERITY_LABELS }, code);
export const medicationStatusLabel = (code: string) => lookup(MEDICATION_STATUS_LABELS, code);
/** Trạng thái của đơn thuốc, chỉ định, kết quả. */
export const recordStatusLabel = (code: string) => lookup(RECORD_STATUS_LABELS, code);

/** Server trả 'unknown' khi người bệnh chưa khai nhóm máu. */
export const bloodTypeLabel = (code?: string | null) => (code && code !== 'unknown' ? code : 'Chưa cập nhật');

const GENDER_LABELS: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };

/** Chưa khai (trống hoặc 'unknown') thì không được đoán giới tính. */
export const genderLabel = (code?: string | null) => GENDER_LABELS[code?.toLowerCase() ?? ''] ?? 'Chưa cập nhật';

/** Tên từ API có thể đã kèm học vị ("BS …", "ThS.BS …"): kết quả chỉ có đúng một chữ BS. */
export const doctorName = (name: string) => {
  const bare = name.trim().replace(/^(?:(?:BS|Bác sĩ)(?:\.\s*|\s+))+/i, '');
  return /(?:^|[.\s])BS(?:CK|NT|[.\s])/i.test(bare) ? bare : `BS. ${bare}`;
};
