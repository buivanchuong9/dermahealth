import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyPortalBuild } from './verify-portal-build.mjs';
import { boundaryViolations } from './check-portal-boundaries.mjs';
import { portalsAgree } from '../src/shared/portalAgreement.ts';

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

const build = (portal, extra = {}) =>
  tree({
    'index.html': `<meta name="app-portal" content="${portal}">`,
    'portal.json': JSON.stringify({ portal }),
    'assets/index-AAAAAAAA.js': `"dh-portal-marker:${portal}"`,
    ...extra,
  });

test('accepts a build of the expected portal', () => {
  assert.deepEqual(verifyPortalBuild(build('user'), 'user'), []);
  assert.deepEqual(verifyPortalBuild(build('admin'), 'admin'), []);
});

test('rejects the wrong portal', () => {
  assert.notDeepEqual(verifyPortalBuild(build('user'), 'admin'), []);
});

for (const [name, extra] of [
  ['a staff screen chunk', { 'assets/StaffManagement-BBBBBBBB.js': '' }],
  ['the admin marker', { 'assets/x.js': '"dh-portal-marker:admin"' }],
  ['a production hostname', { 'assets/x.js': 'https://dermahealth.fitdnu.id.vn' }],
]) {
  test(`rejects a user build holding ${name}`, () => {
    assert.notDeepEqual(verifyPortalBuild(build('user', extra), 'user'), []);
  });
}

test('rejects a missing stamp or directory', () => {
  assert.notDeepEqual(verifyPortalBuild(tree({ 'index.html': '' }), 'user'), []);
  assert.notDeepEqual(verifyPortalBuild('/does/not/exist', 'user'), []);
});

test('portal imports may not cross, and shared code may not reach into a portal', () => {
  const src = tree({
    'portals/user/a.ts': "import x from '../admin/b';",
    'portals/admin/b.ts': "import y from '../../shared/c';",
    'shared/c.ts': "const z = () => import('../portals/user/a');",
  });
  assert.equal(boundaryViolations(src).length, 2);
});

test('the app starts only when constant, meta tag and marker agree', () => {
  assert.equal(portalsAgree('admin', 'admin', 'dh-portal-marker:admin'), true);
  assert.equal(portalsAgree('admin', 'user', 'dh-portal-marker:admin'), false);
  assert.equal(portalsAgree('user', 'user', 'dh-portal-marker:admin'), false);
  assert.equal(portalsAgree(null, null, 'dh-portal-marker:null'), false);
});
