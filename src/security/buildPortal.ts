import { resolvePortal, type Portal } from './portal';

/** The portal this bundle was built for; null means the build is misconfigured. */
export const BUILD_PORTAL: Portal | null = resolvePortal(import.meta.env.VITE_PORTAL);

/** The build portal for code that only runs after startup has verified it. */
export function requireBuildPortal(): Portal {
  if (!BUILD_PORTAL) throw new Error('VITE_PORTAL must be "user" or "admin".');
  return BUILD_PORTAL;
}
