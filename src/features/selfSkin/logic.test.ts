import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_IMAGE_BYTES, createSubmissionKeys, errorView, imageProblem } from './logic.ts';

test('each submit gets a new key; only an unchanged retry reuses it', () => {
  let n = 0;
  const keyFor = createSubmissionKeys(() => `k${(n += 1)}`);
  assert.equal(keyFor('a', false), 'k1');
  assert.equal(keyFor('a', true), 'k1');
  assert.equal(keyFor('a', false), 'k2', 'a fresh submit of the same content');
  assert.equal(keyFor('b', true), 'k3', 'a retry after the content changed');
});

test('the default key is a random UUID', () => {
  const keyFor = createSubmissionKeys();
  assert.match(keyFor('a', false), /^[0-9a-f-]{36}$/);
  assert.notEqual(keyFor('a', false), keyFor('a', false));
});

test('retry is offered for 503 and 429 only', () => {
  for (const code of ['AI_SERVICE_UNAVAILABLE', 'AI_SERVICE_TIMEOUT', 'AI_USAGE_BUSY', 'AI_RESULT_SAVE_FAILED']) {
    assert.equal(errorView({ status: 503, code }).retryable, true, code);
  }
  assert.equal(errorView({ status: 429 }).retryable, true);
  assert.equal(errorView({ status: 402, code: 'AI_QUOTA_EXHAUSTED' }).retryable, false);
  assert.equal(errorView({ status: 400, code: 'AI_IMAGE_REJECTED' }).retryable, false);
});

test('each backend code has its own plain message', () => {
  const codes = ['AI_QUOTA_EXHAUSTED', 'AI_IMAGE_REJECTED', 'AI_SERVICE_UNAVAILABLE', 'AI_SERVICE_TIMEOUT', 'AI_USAGE_BUSY', 'AI_RESULT_SAVE_FAILED', 'RATE_LIMITED'];
  const messages = codes.map((code) => errorView({ status: 500, code }).message);
  assert.equal(new Set(messages).size, codes.length);
  for (const message of messages) assert.doesNotMatch(message, /AI_|idempotency|HTTP|503/i);
});

test('only a portal mismatch signs the user out', () => {
  assert.equal(errorView({ status: 403, code: 'PORTAL_MISMATCH' }).signOut, true);
  assert.equal(errorView({ status: 403, code: 'AUTH_FORBIDDEN' }).signOut, false);
});

test('client image checks', () => {
  assert.equal(imageProblem({ type: 'image/jpeg', size: 10 }), null);
  assert.notEqual(imageProblem({ type: 'application/pdf', size: 10 }), null);
  assert.notEqual(imageProblem({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 }), null);
});
