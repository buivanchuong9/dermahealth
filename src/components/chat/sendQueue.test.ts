import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSendQueue } from './sendQueue.ts';

const tooMany = Object.assign(new Error('429'), { status: 429 });

test('sends in order and waits out 429', async () => {
  const waits: number[] = [];
  const enqueue = createSendQueue(async (ms) => void waits.push(ms));
  const done: string[] = [];
  let refused = 2;
  await Promise.all([
    enqueue(async () => {
      if (refused-- > 0) throw tooMany;
      done.push('a');
    }),
    enqueue(async () => void done.push('b')),
  ]);
  assert.deepEqual(done, ['a', 'b']);
  assert.deepEqual(waits, [1000, 2000]);
});

test('gives up on other errors without blocking the next message', async () => {
  const enqueue = createSendQueue(async () => undefined);
  const failed = enqueue(async () => {
    throw new Error('no');
  });
  const next = enqueue(async () => 'ok');
  await assert.rejects(failed, /no/);
  assert.equal(await next, 'ok');
  await assert.rejects(enqueue(async () => { throw tooMany; }), /429/);
});
