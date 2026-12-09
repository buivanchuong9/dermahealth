// Usage: node scripts/verify-portal-build.mjs <dir> <user|admin>
// Proves a build output is the portal it claims to be before it is deployed.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORTALS = ['user', 'admin'];

// Lazy screens produce chunks named after their module, so their presence is detectable.
const ONLY_IN = {
  admin: [
    'OwnerOperations', 'StaffManagement', 'Reception', 'WorkQueue', 'DoctorReview', 'DoctorPatients',
    'DoctorDashboard', 'AdminDashboard', 'QueueStations', 'PractitionerSchedule', 'EncounterWorkflow',
    'WorkflowInstancePage', 'ReceptionCheckIn', 'ClinicQueue', 'ScanVisit', 'PharmacyVisits',
    'ProductOrders', 'Products',
  ],
  user: ['Register', 'WalkInQueue', 'Progress'],
};
// Menu labels that only one portal's navigation holds.
const TEXT_ONLY_IN = { admin: ['Owner Control Center', 'Quản lý nhân sự', 'Tiếp đón & cấp số'], user: [] };
const PRODUCTION_HOST = /[a-z0-9-]*\.?fitdnu\.id\.vn/i;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

export function verifyPortalBuild(dir, expected) {
  if (!PORTALS.includes(expected)) return [`Expected portal must be user or admin, got "${expected}"`];
  const problems = [];
  const other = PORTALS.find((portal) => portal !== expected);
  const read = (name) => {
    try {
      return readFileSync(join(dir, name), 'utf8');
    } catch {
      problems.push(`${name} is missing`);
      return '';
    }
  };

  const meta = /<meta name="app-portal" content="([^"]*)"/.exec(read('index.html'))?.[1];
  if (meta !== expected) problems.push(`index.html app-portal is "${meta}", expected "${expected}"`);
  let stamp;
  try {
    stamp = JSON.parse(read('portal.json') || '{}').portal;
  } catch {
    problems.push('portal.json is not valid JSON');
  }
  if (stamp !== expected) problems.push(`portal.json portal is "${stamp}", expected "${expected}"`);

  let ownMarker = false;
  let all = [];
  try {
    all = files(dir);
  } catch {
    return [...problems, `${dir} does not exist`];
  }
  for (const path of all) {
    const name = relative(dir, path);
    const base = name.split(/[\\/]/).pop();
    const screen = ONLY_IN[other].find((s) => new RegExp(`^${s}-[A-Za-z0-9_-]{8}\\.js$`).test(base));
    if (screen) problems.push(`${name}: ${other}-only screen ${screen} is in the ${expected} build`);
    if (!/\.(html|js|css|json|webmanifest|svg|txt)$/.test(name)) continue;
    const text = readFileSync(path, 'utf8');
    ownMarker ||= text.includes(`dh-portal-marker:${expected}`);
    if (text.includes(`dh-portal-marker:${other}`)) problems.push(`${name}: holds the ${other} marker`);
    for (const label of TEXT_ONLY_IN[other]) {
      // permission.ts (shared vocabulary) legitimately names some of these; the menu uses `label:`.
      if (text.includes(`label:\`${label}\``)) problems.push(`${name}: holds the ${other} menu item "${label}"`);
    }
    const host = PRODUCTION_HOST.exec(text)?.[0];
    if (host) problems.push(`${name}: contains the production hostname ${host}`);
  }
  if (!ownMarker) problems.push(`no file holds the ${expected} marker`);
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [dir, expected] = process.argv.slice(2);
  const problems = dir && expected ? verifyPortalBuild(dir, expected) : ['Usage: verify-portal-build.mjs <dir> <user|admin>'];
  problems.forEach((problem) => console.error(problem));
  if (problems.length) process.exit(1);
  console.log(`${dir} is a valid ${expected} build.`);
}
