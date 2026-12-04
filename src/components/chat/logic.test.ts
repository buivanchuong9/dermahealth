import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatWorkingHours, imageProblem, mergeBySeq, inboxArrivals, withoutRemoved, pastedFiles } from './logic.ts';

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

test('the inbox rings only for new unread messages outside the open conversation', () => {
  const item = (id: string, unreadCount: number, lastMessageAt: string) => ({ id, unreadCount, lastMessageAt });
  const first = inboxArrivals([item('a', 2, '2026-01-01T10:00:00.000Z')], null, null);
  assert.equal(first.ring, false);
  const same = inboxArrivals([item('a', 2, '2026-01-01T10:00:00.000Z')], first.since, null);
  assert.equal(same.ring, false);
  const next = [item('b', 1, '2026-01-01T10:05:00.000Z')];
  assert.equal(inboxArrivals(next, first.since, null).ring, true);
  assert.equal(inboxArrivals(next, first.since, 'b').ring, false);
  // My own reply moves the conversation up but leaves nothing unread.
  assert.equal(inboxArrivals([item('a', 0, '2026-01-01T10:09:00.000Z')], first.since, null).ring, false);
  // The first message into an empty inbox still rings.
  assert.equal(inboxArrivals(next, inboxArrivals([], null, null).since, null).ring, true);
});

test('drops deleted messages and any quote of them', () => {
  const message = (seq: number, extra = {}) => ({ id: `m${seq}`, seq, deleted: false, ...extra });
  const list = [message(1), message(2, { replyTo: { seq: 1 } }), message(3, { deleted: true })];
  assert.deepEqual(withoutRemoved(list, new Set(['m1'])), [message(2, { replyTo: null })]);
  assert.deepEqual(withoutRemoved(list.slice(0, 2), new Set()), list.slice(0, 2));
});

test('pasting takes pictures, but keeps text copied together with a picture of it', () => {
  const image = { name: 'image.png' };
  const clipboard = (files: { name: string }[], text: string) => ({ files, getData: () => text });
  assert.deepEqual(pastedFiles(clipboard([image], '')), [image]);
  assert.deepEqual(pastedFiles(clipboard([image], 'image.png')), [image]);
  assert.deepEqual(pastedFiles(clipboard([image], 'A1\tB1')), []);
  assert.deepEqual(pastedFiles(clipboard([], 'hello')), []);
});
