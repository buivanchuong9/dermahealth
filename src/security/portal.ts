// The portal a build serves. It is fixed at build time (the Vite mode) and never
// derived from the hostname, the URL or user input. The backend decides the
// portal from the request Origin; this only keeps the two UIs from exposing
// each other's screens.

export const PORTALS = ['user', 'admin'] as const;
export type Portal = (typeof PORTALS)[number];

/** Returns the portal for a raw build flag, or null when it is missing or unknown. */
export function resolvePortal(raw: unknown): Portal | null {
  return typeof raw === 'string' && (PORTALS as readonly string[]).includes(raw)
    ? (raw as Portal)
    : null;
}
