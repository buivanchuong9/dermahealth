import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLERGY_SEVERITY_LABELS,
  bloodTypeLabel,
  medicationStatusLabel,
  recordStatusLabel,
  severityLabel,
} from './medicalLabels.ts';

test('mức độ dị ứng và bệnh được dịch', () => {
  for (const code of Object.keys(ALLERGY_SEVERITY_LABELS)) assert.notEqual(severityLabel(code), code);
  assert.equal(severityLabel('severe'), 'Nặng');
  assert.equal(severityLabel('critical'), 'Nguy kịch');
});

test('trạng thái được dịch theo ngữ cảnh', () => {
  assert.equal(medicationStatusLabel('active'), 'Đang dùng');
  assert.equal(recordStatusLabel('FINAL'), 'Kết quả chính thức');
});

test('mã chưa biết giữ nguyên', () => {
  assert.equal(severityLabel('xyz'), 'xyz');
  assert.equal(recordStatusLabel('Đã ghi nhận'), 'Đã ghi nhận');
});

test('nhóm máu unknown không hiện ra giao diện', () => {
  assert.equal(bloodTypeLabel('unknown'), 'Chưa cập nhật');
  assert.equal(bloodTypeLabel(undefined), 'Chưa cập nhật');
  assert.equal(bloodTypeLabel('O+'), 'O+');
});
