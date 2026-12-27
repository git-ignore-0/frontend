import { useLayoutEffect, useRef } from "react";

/**
 * Brings the window back to where it was when this view was last on screen. `active` is false while
 * another view takes its place.
 */
export function useKeptScroll(active: boolean) {
  const top = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    if (top.current !== null && top.current !== window.scrollY)
      window.scrollTo({ top: top.current, behavior: "instant" });
    // Kept while scrolling: once the view is hidden, a shorter page may have moved the window.
    const keep = () => {
      top.current = window.scrollY;
    };
    keep();
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, [active]);
}
