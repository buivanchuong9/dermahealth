import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLERGY_SEVERITY_LABELS,
  bloodTypeLabel,
  doctorName,
  genderLabel,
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

test('giới tính chưa khai thì ghi Chưa cập nhật', () => {
  assert.equal(genderLabel('male'), 'Nam');
  assert.equal(genderLabel('female'), 'Nữ');
  assert.equal(genderLabel('other'), 'Khác');
  for (const code of [undefined, null, '', 'unknown']) assert.equal(genderLabel(code), 'Chưa cập nhật');
});

test('tên bác sĩ chỉ có một chữ BS', () => {
  for (const name of ['Mai Lan', 'BS Mai Lan', 'BS. Mai Lan', 'BS. BS Mai Lan', 'Bác sĩ Mai Lan']) {
    assert.equal(doctorName(name), 'BS. Mai Lan');
  }
  assert.equal(doctorName('ThS.BS Mai Lan'), 'ThS.BS Mai Lan');
  assert.equal(doctorName('BSCKII Mai Lan'), 'BSCKII Mai Lan');
});
