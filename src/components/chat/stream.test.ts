import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSignals } from './stream.ts';

test('splits signals, skips keep-alives and keeps an unfinished tail', () => {
  const { signals, rest } = parseSignals(
    ': open\n\ndata: {"type":"changed"}\n\n: ping\n\ndata: oops\n\ndata: {"type":"typ',
  );
  assert.deepEqual(signals, [{ type: 'changed' }]);
  assert.equal(rest, 'data: {"type":"typ');
});
