import { useEffect, useRef } from "react";

/**
 * Moves the focus to a title when switching between a saved value and its form took away the pressed
 * button. Returns the title's ref.
 */
export function useTitleFocus(editing: boolean, active = true) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    if (active && document.activeElement === document.body)
      titleRef.current?.focus({ preventScroll: true });
  }, [editing, active]);
  return titleRef;
}
