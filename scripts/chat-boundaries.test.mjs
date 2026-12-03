// The patient build must not contain the staff inbox. Walks every import reachable
// from the patient entry, which is what ends up in dist-user.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const src = resolve('src');

function resolveImport(from, spec) {
  const base = resolve(dirname(from), spec);
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((suffix) => base + suffix)
    .find((path) => existsSync(path) && statSync(path).isFile());
}

function reachable(entry) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    for (const { fileName } of ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles) {
      const next = fileName.startsWith('.') ? resolveImport(file, fileName) : undefined;
      if (next) queue.push(next);
    }
  }
  return [...seen];
}

/** Endpoints and screen text only staff code holds. */
const STAFF_ONLY = [/chat\/inbox/, /transfer-targets/, /claimConversation/, /Hộp thư bệnh nhân.*key|InboxPage/];

test('no staff inbox code is reachable from the patient portal', () => {
  const files = reachable(join(src, 'portals/user/main.tsx'));
  assert.ok(files.some((file) => file.endsWith('MessagesPage.tsx')), 'the walk reaches the patient chat');
  const leaks = files.flatMap((file) => {
    const name = relative(src, file);
    if (name.startsWith('portals/admin/')) return [name];
    const text = readFileSync(file, 'utf8');
    return STAFF_ONLY.filter((pattern) => pattern.test(text)).map((pattern) => `${name}: ${pattern}`);
  });
  assert.deepEqual(leaks, []);
});

test('the same walk does find the inbox in the admin portal', () => {
  const files = reachable(join(src, 'portals/admin/main.tsx'));
  assert.ok(files.some((file) => file.endsWith('InboxPage.tsx')));
});
