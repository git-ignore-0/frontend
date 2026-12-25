import { useEffect, useRef } from "react";

/**
 * The focus of a view with a view below it. Opening that one focuses its title and scrolls to the
 * top; coming back, by any way, focuses the button that opened it. `titleRef` goes to the title on
 * screen. `active` is false while neither view is shown, when nothing moves.
 */
export function useSubViewFocus(open: boolean, active: boolean) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const shown = useRef({ open, active });
  useEffect(() => {
    const before = shown.current;
    shown.current = { open, active };
    if (!active || !before.active || before.open === open) return;
    if (open) {
      titleRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      // A press in the account menu keeps the focus there.
    } else if (!document.activeElement?.closest("nav")) {
      (openerRef.current ?? titleRef.current)?.focus({ preventScroll: true });
    }
  }, [open, active]);
  return { titleRef, openerRef };
}
