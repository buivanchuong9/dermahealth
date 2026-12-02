// Runs the real deploy and layout scripts against a throwaway directory. `curl` is replaced by a
// stand-in that serves files the way nginx would, so no server or network is touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SHA = 'abc123';

function write(path, content, mode) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  if (mode) chmodSync(path, mode);
}

const page = (portal, tag = 'new') =>
  `<meta name="app-portal" content="${portal}">${tag}<script src="/assets/index-${portal}.js"></script>`;

function dist(dir, portal, { claims = portal, sha = SHA, tag } = {}) {
  write(join(dir, 'index.html'), page(claims, tag));
  write(join(dir, 'portal.json'), JSON.stringify({ portal: claims, gitSha: sha }));
  write(join(dir, `assets/index-${claims}.js`), '');
}

// A server: `current` points at a release; `nginx` says whether folders are chosen per host.
function sandbox({ layout = true, perHost = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'deploy-')));
  const base = join(root, 'frontend');
  const old = join(base, 'release-old');
  dist(old, 'user', { tag: 'old' });
  if (layout) {
    dist(join(old, 'user'), 'user', { tag: 'old' });
    dist(join(old, 'admin'), 'admin', { tag: 'old' });
  }
  symlinkSync(old, join(base, 'current'));
  const prefix = join(root, 'nginx');
  write(
    join(prefix, 'conf/nginx.conf'),
    `events {}\nhttp {\n    server {\n        root ${base}/current${perHost ? '/$portal_dir' : ''};\n    }\n}\n`,
  );

  const bin = join(root, 'bin');
  write(join(bin, 'curl'), `#!/usr/bin/env node
const fs = require('node:fs'); const args = process.argv.slice(2);
const host = args[args.indexOf('-H') + 1].slice('Host: '.length);
const out = args[args.indexOf('-o') + 1];
const path = new URL(args.find((a) => a.startsWith('http://'))).pathname;
const status = args.includes('-w');
const conf = fs.readFileSync(${JSON.stringify(join(prefix, 'conf/nginx.conf'))}, 'utf8');
const folder = conf.includes('portal_dir') ? (host.startsWith('admin') ? '/admin' : '/user') : '';
if (path === '/api/v1/me') { process.stdout.write('401'); process.exit(0); }
if (path.startsWith('/.')) { process.stdout.write('404'); process.exit(0); }
const file = ${JSON.stringify(join(base, 'current'))} + folder + (path === '/' ? '/index.html' : path);
if (!fs.existsSync(file)) { if (status) { process.stdout.write('404'); process.exit(0); } process.exit(22); }
if (status) { process.stdout.write('200'); process.exit(0); }
fs.copyFileSync(file, out);
`, 0o755);
  write(join(bin, 'flock'), '#!/bin/sh\nexit 0\n', 0o755);
  write(join(bin, 'nginx'), `#!/bin/sh\ncase "$*" in *-t*) [ -z "$NGINX_REJECTS" ] ;; *) exit 0 ;; esac\n`, 0o755);
  // BSD mv (macOS) has no -T; rename(2) replaces a symlink atomically, as GNU `mv -T` does.
  if (spawnSync('mv', ['--version']).status !== 0) {
    write(join(bin, 'mv'), `#!/usr/bin/env node
const fs = require('node:fs'); const [from, to] = process.argv.slice(2).filter((a) => !a.startsWith('-'));
fs.renameSync(from, to);
`, 0o755);
  }

  const env = {
    ...process.env, PATH: `${bin}:${process.env.PATH}`, BASE: base, ORIGIN_URL: 'http://127.0.0.1:1',
    USER_HOST: 'user.test', ADMIN_HOST: 'admin.test', NGINX_PREFIX: prefix, NGINX_BIN: join(bin, 'nginx'),
  };
  const artifact = join(root, 'artifact');
  const run = (script, args = [], extra = {}) =>
    spawnSync('bash', [resolve(here, script), ...args], { env: { ...env, ...extra }, encoding: 'utf8' });
  const deploy = (extra = {}) =>
    run('deploy-frontend.sh', [], { ARTIFACT_DIR: artifact, RELEASE_ID: '1', GIT_SHA: SHA, ...extra });
  const live = () => readlinkSync(join(base, 'current'));
  const conf = () => readFileSync(join(prefix, 'conf/nginx.conf'), 'utf8');
  return { base, old, artifact, run, deploy, live, conf };
}

function artifact(s, admin = {}) {
  dist(join(s.artifact, 'dist-user'), 'user');
  dist(join(s.artifact, 'dist-admin'), 'admin', admin);
}

test('deploys both portals into their own folders', () => {
  const s = sandbox();
  artifact(s);
  const result = s.deploy();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(s.live(), join(s.base, 'release-1'));
  assert.match(readFileSync(join(s.base, 'current/admin/index.html'), 'utf8'), /content="admin"/);
  assert.match(readFileSync(join(s.base, 'current/user/index.html'), 'utf8'), /content="user"/);
});

for (const [name, admin] of [
  ['a user build in the admin slot', { claims: 'user' }],
  ['a build from another commit', { sha: 'zzz' }],
]) {
  test(`refuses ${name} before touching the live site`, () => {
    const s = sandbox();
    artifact(s, admin);
    assert.notEqual(s.deploy().status, 0);
    assert.equal(s.live(), s.old);
    assert.equal(existsSync(join(s.base, 'release-1')), false);
  });
}

test('rolls back when nginx still serves one folder for both hosts', () => {
  const s = sandbox({ perHost: false });
  artifact(s);
  const result = s.deploy();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Rollback completed/);
  assert.equal(s.live(), s.old);
});

test('refuses to deploy over a release without the two folders', () => {
  const s = sandbox({ layout: false });
  artifact(s);
  assert.notEqual(s.deploy().status, 0);
  assert.equal(s.live(), s.old);
});

test('layout switch: dry run writes nothing', () => {
  const s = sandbox({ layout: false, perHost: false });
  const before = s.conf();
  const result = s.run('switch-to-portal-layout.sh');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(s.conf(), before);
  assert.equal(s.live(), s.old);
});

test('layout switch: applies, keeps content, is repeatable, and a deploy then works', () => {
  const s = sandbox({ layout: false, perHost: false });
  const result = s.run('switch-to-portal-layout.sh', ['--apply']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(s.conf(), /map \$host \$portal_dir \{\n\s+default user;\n\s+admin\.test admin;/);
  assert.match(s.conf(), /current\/\$portal_dir;/);
  for (const folder of ['user', 'admin']) {
    assert.match(readFileSync(join(s.base, 'current', folder, 'index.html'), 'utf8'), /old/);
  }
  const after = s.conf();
  assert.equal(s.run('switch-to-portal-layout.sh', ['--apply']).status, 0);
  assert.equal(s.conf(), after);
  artifact(s);
  assert.equal(s.deploy().status, 0);
});

test('layout switch: restores nginx when it rejects the new config', () => {
  const s = sandbox({ layout: false, perHost: false });
  const before = s.conf();
  const result = s.run('switch-to-portal-layout.sh', ['--apply'], { NGINX_REJECTS: '1' });
  assert.notEqual(result.status, 0);
  assert.equal(s.conf(), before);
});

for (const [portal, other] of [['user', 'admin'], ['admin', 'user']]) {
  test(`deploying only ${portal} leaves ${other} exactly as it was`, () => {
    const s = sandbox();
    dist(join(s.artifact, `dist-${portal}`), portal);
    const result = s.deploy({ PORTAL: portal });
    assert.equal(result.status, 0, result.stderr);
    const read = (folder) => readFileSync(join(s.base, 'current', folder, 'index.html'), 'utf8');
    assert.match(read(portal), /new/);
    assert.match(read(other), /old/);
    assert.doesNotMatch(result.stdout, new RegExp(`Checking ${other}\\.test`));
  });
}

test('the second job keeps what the first one released', () => {
  const s = sandbox();
  artifact(s);
  assert.equal(s.deploy({ PORTAL: 'user' }).status, 0);
  assert.equal(s.deploy({ PORTAL: 'admin', RELEASE_ID: '2' }).status, 0);
  for (const folder of ['user', 'admin']) {
    assert.match(readFileSync(join(s.base, 'current', folder, 'index.html'), 'utf8'), /new/);
  }
});

test('a failing admin deploy keeps the user release that went before it', () => {
  const s = sandbox();
  artifact(s, { sha: 'zzz' });
  assert.equal(s.deploy({ PORTAL: 'user' }).status, 0);
  const afterUser = s.live();
  assert.notEqual(s.deploy({ PORTAL: 'admin', RELEASE_ID: '2' }).status, 0);
  assert.equal(s.live(), afterUser);
});

test('an unknown PORTAL is refused', () => {
  const s = sandbox();
  artifact(s);
  assert.notEqual(s.deploy({ PORTAL: 'staff' }).status, 0);
  assert.equal(s.live(), s.old);
});
