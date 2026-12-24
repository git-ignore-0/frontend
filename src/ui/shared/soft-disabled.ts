// Buttons that refuse a press but keep keyboard focus. A natively disabled button drops the focus
// of whoever just pressed it, and a keyboard never reaches it to hear why.

function guarded(blocked: boolean | undefined, onClick: () => void) {
  return {
    "aria-disabled": blocked || undefined,
    onClick: () => {
      if (!blocked) onClick();
    },
  };
}

/** Looks and reads as disabled: `data-disabled` draws the theme's disabled look. */
export function softDisabled(disabled: boolean | undefined, onClick: () => void) {
  return { "data-disabled": disabled || undefined, ...guarded(disabled, onClick) };
}

/** At work on the last press: keeps its own look, reads as busy and ignores further presses. */
export function busy(working: boolean | undefined, onClick: () => void) {
  return { "aria-busy": working || undefined, ...guarded(working, onClick) };
}
