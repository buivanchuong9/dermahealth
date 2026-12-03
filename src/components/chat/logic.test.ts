import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatWorkingHours, imageProblem, mergeBySeq } from './logic.ts';

test('explains why a file cannot be sent', () => {
  const ok = { name: 'a.jpg', type: 'image/jpeg', size: 1000 };
  assert.equal(imageProblem(ok), null);
  assert.match(imageProblem({ ...ok, size: 10 * 1024 * 1024 + 1 })!, /quá lớn/);
  assert.match(imageProblem({ ...ok, type: 'image/gif' })!, /JPEG, PNG hoặc WebP/);
  assert.match(imageProblem({ name: 'a.HEIC', type: '', size: 1 })!, /HEIC/);
});

test('merges by sequence without duplicates', () => {
  const merged = mergeBySeq([{ seq: 1, v: 'a' }, { seq: 3, v: 'c' }], [{ seq: 2, v: 'b' }, { seq: 3, v: 'C' }]);
  assert.deepEqual(merged.map((m) => `${m.seq}${m.v}`), ['1a', '2b', '3C']);
});

test('groups working hours by day', () => {
  assert.equal(
    formatWorkingHours([
      { dayOfWeek: 1, startMinute: 480, endMinute: 720 },
      { dayOfWeek: 1, startMinute: 810, endMinute: 1020 },
    ]),
    'Thứ 2 08:00–12:00, 13:30–17:00',
  );
});
