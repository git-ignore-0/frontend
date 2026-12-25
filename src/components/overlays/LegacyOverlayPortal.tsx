"use client";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The app's wrapper for legacy overlays. It sits outside the content and carries the old type. */
export const LEGACY_OVERLAY_HOST_ID = "nfv-legacy-overlays";

/**
 * Renders a legacy dialog outside every query container, which would trap `position: fixed`.
 * Without the host the children render in place.
 */
export function LegacyOverlayPortal({ children }: { children: ReactNode }) {
  // Read during render, so the dialog's ref is set before its own effects run.
  const [host] = useState(() =>
    typeof document === "undefined" ? null : document.getElementById(LEGACY_OVERLAY_HOST_ID),
  );
  return host ? createPortal(children, host) : children;
}
