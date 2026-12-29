"use client";

// Figma ActionIcon · Copy 169:7509.
import { ActionIcon, Tooltip } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "@/lib/clipboard";
import classes from "./CopyActionIcon.module.css";
import { CheckIcon, CopyIcon } from "./icons";
import { LiveMessage } from "./LiveMessage";

/** How long the copied state is shown. */
const COPIED_MS = 1000;

export type CopyActionIconProps = {
  /** Accessible name and tooltip; say what is copied. */
  label: string;
  /** Replaces `label` for a moment after copying. */
  copiedLabel: string;
  value: string;
  /** Called after each successful clipboard write. */
  onCopied?: () => void;
  /** Called when the clipboard is unavailable or refuses the write. */
  onCopyError?: (error: unknown) => void;
};

export function CopyActionIcon({
  label,
  copiedLabel,
  value,
  onCopied,
  onCopyError,
}: CopyActionIconProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Not Mantine `useClipboard`: its `copied` stays true, so a repeated copy goes unnoticed.
  const copy = async () => {
    try {
      await copyTextToClipboard(value);
    } catch (error) {
      clearTimeout(timer.current);
      setCopied(false);
      onCopyError?.(error);
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    setCopied(true);
    onCopied?.();
  };
  const text = copied ? copiedLabel : label;

  return (
    <>
      <Tooltip label={text} events={{ hover: true, focus: true, touch: false }}>
        <ActionIcon
          className={classes.root}
          variant="subtle"
          size={32}
          aria-label={text}
          onClick={copy}
        >
          {/* Touch screens get no tooltip, so the icon shows the result too. */}
          {copied ? <CheckIcon size={18} strokeWidth={2.4} /> : <CopyIcon />}
        </ActionIcon>
      </Tooltip>
      {/* A changed `aria-label` is not announced. */}
      <LiveMessage>{copied ? copiedLabel : ""}</LiveMessage>
    </>
  );
}
