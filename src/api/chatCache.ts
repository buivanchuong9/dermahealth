// What was already loaded, so reopening a chat paints at once. Memory only: this is
// medical content, so nothing is written to disk, and signing out empties it.
import { onAccessTokenCleared } from './authToken';

const MAX_THREADS = 30;
const MAX_FILES = 150;

const threads = new Map<string, unknown>();
const files = new Map<string, string>();

/** Re-inserting keeps the most recently used entries at the end. */
function put<T>(map: Map<string, T>, key: string, value: T, max: number, drop?: (value: T) => void) {
  map.delete(key);
  map.set(key, value);
  for (const [oldKey, oldValue] of map) {
    if (map.size <= max) break;
    map.delete(oldKey);
    drop?.(oldValue);
  }
}

export const readThread = <T>(key: string) => threads.get(key) as T | undefined;
export const saveThread = (key: string, value: unknown) => put(threads, key, value, MAX_THREADS);
export const forgetThread = (key: string) => void threads.delete(key);

export const readFileUrl = (key: string) => files.get(key);
export function saveFileUrl(key: string, blob: Blob): string {
  const url = files.get(key) ?? URL.createObjectURL(blob);
  put(files, key, url, MAX_FILES, (old) => URL.revokeObjectURL(old));
  return url;
}

export function clearChatCache(): void {
  threads.clear();
  files.forEach((url) => URL.revokeObjectURL(url));
  files.clear();
}

onAccessTokenCleared(clearChatCache);
