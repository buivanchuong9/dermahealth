import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  LOGIN_FAILED_MESSAGE,
  PORTAL_MISMATCH_MESSAGE,
  apiErrorFromBody,
  isPortalMismatch,
  loginErrorMessage,
} from './apiErrors.ts';

test('PORTAL_MISMATCH always shows the neutral message, whatever the server wrote', () => {
  const error = apiErrorFromBody(403, {
    code: 'PORTAL_MISMATCH',
    message: 'Tài khoản này thuộc cổng quản trị.',
    requestId: 'req-1',
  });
  assert.equal(isPortalMismatch(error), true);
  assert.equal(error.message, PORTAL_MISMATCH_MESSAGE);
  assert.equal(error.status, 403);
  assert.equal(error.requestId, 'req-1');
  assert.doesNotMatch(error.message, /quản trị|bệnh nhân|admin|user/i);
});

test('the code is read from a nested error object too', () => {
  const error = apiErrorFromBody(403, { error: { code: 'PORTAL_MISMATCH', message: 'x' } });
  assert.equal(isPortalMismatch(error), true);
});

test('other errors keep the server message and are not portal mismatches', () => {
  const error = apiErrorFromBody(403, { code: 'AUTH_FORBIDDEN', message: 'Không có quyền.' });
  assert.equal(isPortalMismatch(error), false);
  assert.equal(error.message, 'Không có quyền.');
  assert.equal(apiErrorFromBody(500, undefined).message, 'Request failed with status 500');
});

test('every refused sign-in shows one message', () => {
  const refusals = [
    new ApiError('Email hoặc mật khẩu không đúng.', 401, undefined, 'AUTH_INVALID_CREDENTIALS'),
    new ApiError('Tài khoản bị khóa.', 401, undefined, 'AUTH_ACCOUNT_LOCKED'),
    new ApiError('khác', 403, undefined, 'PORTAL_MISMATCH'),
    new ApiError('khác', 401),
  ];
  for (const error of refusals) assert.equal(loginErrorMessage(error), LOGIN_FAILED_MESSAGE);
});

test('throttling and unexpected failures are not disguised as bad credentials', () => {
  assert.equal(
    loginErrorMessage(new ApiError('Bạn thao tác quá nhanh.', 429, undefined, 'RATE_LIMITED')),
    'Bạn thao tác quá nhanh.',
  );
  assert.notEqual(loginErrorMessage(new ApiError('boom', 500)), LOGIN_FAILED_MESSAGE);
  assert.notEqual(loginErrorMessage(new Error('network')), LOGIN_FAILED_MESSAGE);
});
