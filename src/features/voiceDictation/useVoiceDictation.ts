import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { forgetThread, readThread, saveThread } from '../../api/chatCache';
import { openRecorder, toWav } from './browser';
import { insertTranscript, sentenceCase, swapPassage } from './draft';
import { DictationSession, isActive } from './session';

export interface Transcript {
  rawTranscript: string;
  cleanedTranscript: string;
  cleanupApplied: boolean;
  warnings: string[];
}

export interface Outcome extends Transcript {
  /** Which of the two is in the draft; 'none' when it did not fit or was taken out. */
  shown: 'cleaned' | 'raw' | 'none';
  /** Inserted at the start of a sentence, so it was capitalised. */
  opens: boolean;
}

/** A dictated draft that was not sent survives leaving the conversation (memory only). */
export const readDictatedDraft = (key: string) => readThread<string>(`voice:${key}`);

const LEAVE = 'Còn bản ghi âm chưa chuyển thành chữ. Rời đi sẽ bỏ bản ghi này. Tiếp tục?';

export function useVoiceDictation(options: {
  draftKey: string;
  draft: string;
  setDraft: (text: string) => void;
  maxLength: number;
  input: () => HTMLTextAreaElement | null | undefined;
  loadEnabled: () => Promise<{ enabled: boolean }>;
  transcribe: (wav: Blob, signal: AbortSignal) => Promise<Transcript>;
}) {
  const { draft, draftKey, setDraft, maxLength, input, loadEnabled, transcribe } = options;
  const dictated = useRef(readDictatedDraft(draftKey) !== undefined);
  const [enabled, setEnabled] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [notFit, setNotFit] = useState(false);
  // The session outlives renders; the effect below keeps its callbacks current.
  const [session] = useState(() => new DictationSession<Transcript>());

  useEffect(() => {
    session.use({
      open: openRecorder,
      prepare: toWav,
      transcribe,
      deliver: (result) => {
        const caret = input()?.selectionStart ?? draft.length;
        const next = insertTranscript(draft, caret, result.cleanedTranscript, maxLength);
        setNotFit(!next);
        setOutcome({ ...result, shown: next ? 'cleaned' : 'none', opens: next?.opens ?? false });
        if (!next) return;
        dictated.current = true;
        setDraft(next.text);
        window.requestAnimationFrame(() => {
          const box = input();
          box?.focus();
          box?.setSelectionRange(next.caret, next.caret);
        });
      },
      now: () => performance.now(),
      later: (work, ms) => {
        const timer = window.setTimeout(work, ms);
        return () => window.clearTimeout(timer);
      },
    });
  });
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const busy = isActive(state.phase);

  useEffect(() => {
    if (!draft.trim()) dictated.current = false;
    if (dictated.current) saveThread(`voice:${draftKey}`, draft);
    else forgetThread(`voice:${draftKey}`);
  }, [draft, draftKey]);

  const asked = useRef(loadEnabled);
  useEffect(() => {
    let active = true;
    asked.current().then(
      (status) => active && setEnabled(status.enabled),
      () => undefined,
    );
    return () => {
      active = false;
      session.dispose();
    };
  }, [session]);

  // Closing the tab or moving elsewhere would throw the recording away: ask first. A
  // recording waiting for a retry is still unsaved work.
  const unsaved = busy || !!state.failure?.retryable;
  useEffect(() => {
    if (!unsaved) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    const click = (event: MouseEvent) => {
      const leaving = (event.target as Element | null)?.closest?.('.groups__item:not([aria-current]), a[href], .ant-menu-item');
      if (!leaving) return;
      // Accepting leaves; unmounting then releases everything.
      if (window.confirm(LEAVE)) return session.dispose();
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
    };
  }, [unsaved, session]);

  /** Exchanges the dictated passage for another version of it, if it is untouched. */
  const replace = (shown: Outcome['shown']) => {
    if (!outcome || outcome.shown === 'none') return;
    const written = (version: Outcome['shown']) => {
      const words = version === 'raw' ? outcome.rawTranscript : version === 'cleaned' ? outcome.cleanedTranscript : '';
      return outcome.opens ? sentenceCase(words) : words;
    };
    const from = written(outcome.shown);
    const to = written(shown);
    const text = swapPassage(draft, from, to, maxLength);
    if (text === null) return false;
    setDraft(text);
    setOutcome({ ...outcome, shown });
    return true;
  };

  const close = () => {
    session.dismiss();
    setOutcome(null);
    setNotFit(false);
  };

  return {
    enabled,
    state,
    busy,
    session,
    outcome,
    notFit,
    replace,
    close,
    cancel: () => {
      session.cancel();
      input()?.focus();
    },
    start: () => {
      setOutcome(null);
      setNotFit(false);
      void session.start();
    },
  };
}

export type VoiceDictation = ReturnType<typeof useVoiceDictation>;
