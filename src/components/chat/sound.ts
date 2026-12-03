// The "new message" chime. Only the on/off preference is stored, never content.
import chime from './new-message.wav';

const KEY = 'chat.sound';
/** Messages arriving together, or seen by two pollers, ring once. */
const QUIET_MS = 1_500;
let last = 0;

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Private mode: the choice simply does not survive a reload.
  }
}

export function playNewMessageSound(): void {
  if (!soundEnabled() || Date.now() - last < QUIET_MS) return;
  last = Date.now();
  // Browsers refuse until the user has interacted with the page; that is fine.
  void new Audio(chime).play().catch(() => undefined);
}
