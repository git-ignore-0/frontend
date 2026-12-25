// Buttons that refuse a press but keep keyboard focus. A natively disabled button drops the focus
// of whoever just pressed it, and a keyboard never reaches it to hear why.

/** Refuses presses while `blocked` but keeps its own look; whatever holds it draws the lock. */
export function lockedPress(blocked: boolean | undefined, onClick: () => void) {
  return {
    "aria-disabled": blocked || undefined,
    onClick: () => {
      if (!blocked) onClick();
    },
  };
}

/** Looks and reads as disabled: `data-disabled` draws the theme's disabled look. */
export function softDisabled(disabled: boolean | undefined, onClick: () => void) {
  return { "data-disabled": disabled || undefined, ...lockedPress(disabled, onClick) };
}

/** At work on the last press: keeps its own look, reads as busy and ignores further presses. */
export function busy(working: boolean | undefined, onClick: () => void) {
  return { "aria-busy": working || undefined, ...lockedPress(working, onClick) };
}
