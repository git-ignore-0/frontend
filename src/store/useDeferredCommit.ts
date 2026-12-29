"use client";
import { useEffect, useRef, useState } from "react";

/** What the applied value will be once the commits sent so far come back. */
function pending<T>(sent: T[], applied: T) {
  return sent.length ? sent[sent.length - 1] : applied;
}

/**
 * A value the reader changes, committed once it stops changing for `delayMs` and never while
 * `paused`. Quick changes send one commit, and none when the value ends where it started. The
 * value is never reset by the echo of its own commits; a change from outside (history, clearing
 * filters) replaces it.
 */
export function useDeferredCommit<T>(
  applied: T,
  commit: (value: T) => void,
  {
    delayMs,
    paused = false,
    normalize = (value) => value,
  }: { delayMs: number; paused?: boolean; normalize?: (value: T) => T },
) {
  const [value, setValue] = useState(applied);
  // Commits sent but not yet seen back in the applied value, oldest first.
  const sent = useRef<T[]>([]);
  const latest = useRef({ applied, commit, normalize });
  useEffect(() => {
    latest.current = { applied, commit, normalize };
  });

  useEffect(() => {
    const echo = sent.current.indexOf(applied);
    if (echo >= 0) {
      sent.current.splice(0, echo + 1);
      return;
    }
    sent.current = [];
    setValue(applied);
  }, [applied]);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      const next = latest.current.normalize(value);
      if (Object.is(next, pending(sent.current, latest.current.applied))) return;
      sent.current.push(next);
      latest.current.commit(next);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, paused, value]);

  return [value, setValue] as const;
}
