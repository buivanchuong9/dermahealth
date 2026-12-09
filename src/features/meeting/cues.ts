// Sounds of a call, made in the browser so no file is shipped. The ringtone is a familiar
// phone melody that repeats, deliberately unlike the short "new message" chime, so a
// ringing call is never mistaken for a message.
import { soundEnabled } from "../../components/chat/sound";
import { setSteadyInterval, setSteadyTimeout } from "../attention/timers";

type AudioCtor = typeof AudioContext;

let context: AudioContext | undefined;
let unlockBound = false;

/** Browsers only start audio after the person has touched the page; do it on the first touch. */
function unlock() {
  if (unlockBound || typeof document === "undefined") return;
  unlockBound = true;
  const resume = () => void audio();
  document.addEventListener("pointerdown", resume, { passive: true });
  document.addEventListener("keydown", resume);
}

function audio(): AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  if (!context) {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return undefined;
    try {
      context = new Ctor();
    } catch {
      return undefined;
    }
  }
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}

/** One soft note: a short attack and an exponential fade, so it never clicks. */
function note(ctx: AudioContext, frequency: number, at: number, length: number, volume: number, type: OscillatorType) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/**
 * The opening of Tárrega's "Gran Vals" (public domain), the tune everyone knows from phones.
 * [Hz, seconds from the start of the phrase, seconds it sounds]
 */
export const RING_PHRASE: ReadonlyArray<readonly [number, number, number]> = [
  [659.25, 0, 0.13], // E5
  [587.33, 0.14, 0.13], // D5
  [369.99, 0.28, 0.26], // F#4
  [415.3, 0.56, 0.26], // G#4
  [554.37, 0.84, 0.13], // C#5
  [493.88, 0.98, 0.13], // B4
  [293.66, 1.12, 0.26], // D4
  [329.63, 1.4, 0.26], // E4
  [493.88, 1.68, 0.13], // B4
  [440, 1.82, 0.13], // A4
  [277.18, 1.96, 0.26], // C#4
  [329.63, 2.24, 0.26], // E4
  [440, 2.52, 0.7], // A4, held
];
export const RING_EVERY_MS = 4_200;
/** A call nobody answers stops ringing here; the server stops offering it soon after. */
export const RING_LIMIT_MS = 60_000;

function phrase() {
  const ctx = audio();
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime + 0.02;
  for (const [frequency, offset, length] of RING_PHRASE) {
    note(ctx, frequency, start + offset, length, 0.3, "triangle");
    note(ctx, frequency * 2, start + offset, length * 0.7, 0.05, "sine");
  }
}

/** Rings until the returned function is called (or the limit passes). */
export function startRinging(): () => void {
  unlock();
  phrase();
  // Steady timers: the phrase must repeat on time in a tab that is in the background.
  const stopEvery = setSteadyInterval(phrase, RING_EVERY_MS);
  setSteadyTimeout(stopEvery, RING_LIMIT_MS);
  return stopEvery;
}

function cue(notes: ReadonlyArray<readonly [number, number]>) {
  if (!soundEnabled()) return;
  unlock();
  const ctx = audio();
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime + 0.02;
  for (const [frequency, offset] of notes) note(ctx, frequency, start + offset, 0.16, 0.14, "sine");
}

/** Someone came into the call: two notes going up. */
export const playJoinCue = () => cue([[587.33, 0], [880, 0.11]]);
/** Someone left the call: two notes going down. */
export const playLeaveCue = () => cue([[880, 0], [587.33, 0.11]]);
