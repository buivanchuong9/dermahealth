// Pure parts of dictation, so node --test can run them.

export const SAMPLE_RATE = 16_000;
export const MAX_SECONDS = 60;

export interface MedicationDraft {
  name?: string;
  dose?: string;
  frequency?: string;
  durationDays?: number;
  instructions?: string;
}

export interface ConclusionDraft {
  diagnosis?: string;
  advice?: string;
  medications?: MedicationDraft[];
}

export interface Suggestion {
  diagnosis: string;
  advice: string;
  medications: (Omit<Required<MedicationDraft>, "durationDays"> & { durationDays: number | null })[];
}

/** What the doctor already wrote stays; dictation is only ever added after it. */
export function mergeSuggestion(current: ConclusionDraft, suggestion: Suggestion): ConclusionDraft {
  const append = (before: string | undefined, added: string) =>
    [before?.trim(), added.trim()].filter(Boolean).join("\n");
  const existing = (current.medications ?? []).filter(Boolean);
  const known = new Set(existing.map((m) => m.name?.trim().toLowerCase()));
  return {
    diagnosis: append(current.diagnosis, suggestion.diagnosis),
    advice: append(current.advice, suggestion.advice),
    medications: [
      ...existing,
      ...suggestion.medications
        .filter((m) => !known.has(m.name.trim().toLowerCase()))
        // An unsaid number of days stays empty, so the form asks the doctor for it.
        .map(({ durationDays, ...rest }) => ({ ...rest, ...(durationDays ? { durationDays } : {}) })),
    ],
  };
}

/** Mono float samples to a 16-bit PCM WAV file. */
export function encodeWav(samples: Float32Array, rate: number = SAMPLE_RATE): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return buffer;
}
