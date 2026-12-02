// Fails when code crosses the portal boundary:
//   src/portals/user  -/->  src/portals/admin   (and the reverse)
//   anything outside src/portals  -/->  src/portals
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const portalOf = (path) => /^portals\/([^/]+)/.exec(path)?.[1] ?? null;

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

export function boundaryViolations(srcDir) {
  const root = resolve(srcDir);
  const inSrc = (path) => relative(root, path).split(sep).join('/');
  return sources(root).flatMap((file) => {
    const from = inSrc(file);
    // preProcessFile reports static, dynamic and re-export specifiers.
    return ts
      .preProcessFile(readFileSync(file, 'utf8'), true, true)
      .importedFiles.map((item) => item.fileName)
      .filter((spec) => spec.startsWith('.'))
      .map((spec) => inSrc(resolve(dirname(file), spec)))
      .filter((to) => portalOf(to) && portalOf(to) !== portalOf(from))
      .map((to) => `${from} must not import ${to}`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const violations = boundaryViolations('src');
  violations.forEach((violation) => console.error(violation));
  if (violations.length) process.exit(1);
  console.log('Portal boundaries respected.');
}
