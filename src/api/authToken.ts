let accessToken: string | null = null;
let accessTokenExpiresAt: string | null = null;

// Whatever holds data for the signed-in account registers here. This file imports nothing,
// so scripts/verify-sensitive-storage.mjs can load it on its own.
const onClear = new Set<() => void>();

export function onAccessTokenCleared(listener: () => void): void {
  onClear.add(listener);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getAccessTokenExpiresAt(): string | null {
  return accessTokenExpiresAt;
}

export function setAccessToken(token: string, expiresAt: string): void {
  accessToken = token;
  accessTokenExpiresAt = expiresAt;
}

export function clearAccessToken(): void {
  accessToken = null;
  accessTokenExpiresAt = null;
  onClear.forEach((listener) => listener());
}

export function isAccessTokenExpired(): boolean {
  const expiresAt = getAccessTokenExpiresAt();
  if (!expiresAt) return true;
  return Date.parse(expiresAt) <= Date.now();
}
