// Putting dictated words into a message being written, without losing any of it.

export interface Inserted {
  text: string;
  /** Where the cursor goes: right after the new words. */
  caret: number;
  /** The words begin a sentence of the message. */
  opens: boolean;
}

/** The speech engine writes in lower case. A word with capitals of its own ("pH") is left. */
export function sentenceCase(words: string): string {
  const first = words.match(/^\p{L}+/u)?.[0];
  if (!first || first !== first.toLocaleLowerCase('vi')) return words;
  return words.charAt(0).toLocaleUpperCase('vi') + words.slice(1);
}

/** Null when it would not fit: nothing is cut off. */
export function insertTranscript(draft: string, caret: number, words: string, maxLength: number): Inserted | null {
  const at = Math.max(0, Math.min(caret, draft.length));
  const before = draft.slice(0, at);
  const after = draft.slice(at);
  const lead = before && !/\s$/.test(before) ? ' ' : '';
  const trail = after && !/^[\s,.;:?!]/.test(after) ? ' ' : '';
  const opens = !before.trim() || /(?<!\.)[.?!]\s*$|\n\s*$/.test(before);
  const passage = opens ? sentenceCase(words) : words;
  const text = before + lead + passage + trail + after;
  return text.length > maxLength ? null : { text, caret: before.length + lead.length + passage.length, opens };
}

/** Exchanges one passage for another, only while it is still there, once and unedited. */
export function swapPassage(draft: string, from: string, to: string, maxLength: number): string | null {
  const at = draft.indexOf(from);
  if (!from || at < 0 || draft.indexOf(from, at + 1) >= 0) return null;
  const text = draft.slice(0, at) + to + draft.slice(at + from.length);
  return text.length > maxLength ? null : text;
}

export const formatElapsed = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
