"use client";

// The one toast region. It stays mounted while empty, because a `status` added together with its
// text is not reliably announced. The queue and the timeout belong to the caller.
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { NotificationCard, type NotificationTone } from "./NotificationCard";
import classes from "./ToastRegion.module.css";

export type ToastRegionProps = {
  /** Empty when there is no toast. */
  message: string;
  tone: NotificationTone;
  /** A new number for every toast, so the same text twice is shown and announced twice. */
  sequence: number;
  closeLabel: string;
  onClose: () => void;
};

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

export function ToastRegion({ message, tone, sequence, closeLabel, onClose }: ToastRegionProps) {
  const mounted = useSyncExternalStore(subscribe, onClient, onServer);
  if (!mounted) return null;
  // In `body`, so an inert or clipped part of the page cannot take the toast with it.
  return createPortal(
    <div className={classes.region} role="status" aria-live="polite" aria-atomic="true">
      {message && (
        <NotificationCard
          key={sequence}
          tone={tone}
          message={message}
          closeLabel={closeLabel}
          onClose={onClose}
        />
      )}
    </div>,
    document.body,
  );
}
