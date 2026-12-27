"use client";

import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { useKeptScroll } from "@/hooks/useKeptScroll";

type AccountLevelsProps = {
  /** The tab is the open one. */
  current: boolean;
  /** Its pane is on screen, not behind the narrow hub. */
  paneShown: boolean;
  /** The view below the main one, in its place; `null` shows the main one. */
  subView: ReactNode;
  /** For the pane of the main view. */
  className?: string;
  /** The main view; `active` is false while it is off screen. */
  children: (active: boolean) => ReactNode;
};

const focusTitle = (level: HTMLElement | null) =>
  level?.querySelector<HTMLElement>("h2[tabindex]")?.focus({ preventScroll: true });

/**
 * The two levels of an account tab. The main view stays mounted behind the one below it, so coming
 * back, by any way, finds it as it was: its data, where it was scrolled to, and the focus on what
 * opened the other view. A view opened by its own address has no main view until the customer goes
 * up to it. The view below starts at the top, with the focus on its title.
 */
export function AccountLevels({
  current,
  paneShown,
  subView,
  className,
  children,
}: AccountLevelsProps) {
  const open = subView !== null;
  const active = current && paneShown;
  const mainShown = active && !open;
  const [mainOpened, setMainOpened] = useState(!open);
  if (!open && !mainOpened) setMainOpened(true);

  useKeptScroll(mainShown);

  const mainRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  /** Safari does not focus a pressed button, so presses count too. */
  const keepOpener = (event: SyntheticEvent) => {
    const control = (event.target as Element).closest<HTMLElement>("a, button");
    // Events of a dialog come through here as well, from outside the pane.
    if (control && mainRef.current?.contains(control)) openerRef.current = control;
  };

  const shown = useRef({ open, active });
  useEffect(() => {
    const before = shown.current;
    shown.current = { open, active };
    if (!active || !before.active || before.open === open) return;
    if (open) {
      focusTitle(subRef.current);
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    // A press in the account menu keeps the focus there.
    if (document.activeElement?.closest("nav")) return;
    const opener = openerRef.current?.isConnected
      ? openerRef.current
      : mainRef.current?.querySelector<HTMLElement>("[data-opens-sub-view]");
    if (opener) opener.focus({ preventScroll: true });
    else focusTitle(mainRef.current);
  }, [open, active]);

  return (
    <>
      {mainOpened && (
        <div
          ref={mainRef}
          className={className}
          hidden={!current || open}
          onClickCapture={keepOpener}
          onFocusCapture={keepOpener}
        >
          {children(mainShown)}
        </div>
      )}
      {open && <div ref={subRef}>{subView}</div>}
    </>
  );
}
