"use client";
import { useState } from "react";
import { useDeferredCommit } from "./useDeferredCommit";

const SEARCH_DELAY_MS = 350;
const trim = (text: string) => text.trim();

/**
 * Search text typed by the reader. The trimmed text is committed once typing pauses and never
 * while an IME composition is open; see `useDeferredCommit` for echoes and outside changes.
 */
export function useStoreSearch(applied: string, commit: (search: string) => void) {
  const [composing, setComposing] = useState(false);
  const [text, setText] = useDeferredCommit(applied, commit, {
    delayMs: SEARCH_DELAY_MS,
    paused: composing,
    normalize: trim,
  });
  return {
    value: text,
    onChange: setText,
    onCompositionStart: () => setComposing(true),
    onCompositionEnd: () => setComposing(false),
  };
}
