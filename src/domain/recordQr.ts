/** Mã QR hồ sơ bệnh án: cố định theo bệnh nhân, chỉ chứa ID, không chứa thông tin bệnh. */
const PREFIX = 'DHHS:';

export const toRecordQr = (patientId: string) => `${PREFIX}${patientId}`;

/** ID bệnh nhân nếu là mã hồ sơ; null nếu là loại mã khác (ví dụ phiếu khám). */
export function parseRecordQr(code: string): string | null {
  const value = code.trim();
  if (!value.startsWith(PREFIX)) return null;
  const patientId = value.slice(PREFIX.length);
  // Chỉ nhận ký tự của ID để mã lạ không đổi được đường dẫn trang.
  return /^[A-Za-z0-9_-]+$/.test(patientId) ? patientId : null;
}
