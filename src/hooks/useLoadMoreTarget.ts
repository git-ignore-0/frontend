import { useEffect, useState } from "react";

/**
 * Infinite loading: calls `onLoad` while the element given to the returned ref is within one screen
 * below the view. It may mount at any time. One in a hidden pane never fires.
 */
export function useLoadMoreTarget({ enabled, onLoad }: { enabled: boolean; onLoad: () => void }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!target || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoad();
      },
      { rootMargin: `0px 0px ${window.innerHeight}px 0px` },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [target, enabled, onLoad]);
  return setTarget;
}
