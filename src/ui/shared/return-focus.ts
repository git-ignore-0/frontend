export const DIALOG = '[role="dialog"]';

/**
 * Gives the focus back to the control that opened the dialog that has just gone. Mantine gives it
 * back to what had it. That is nothing in Safari, which does not focus a pressed button, nor when
 * the control left with its content. Then the focus is still in the dialog that goes away, or on the
 * body.
 */
export function returnFocus(opener: HTMLElement | undefined) {
  const focused = document.activeElement;
  if (!focused || focused === document.body || focused.closest(DIALOG))
    opener?.focus({ preventScroll: true });
}

/** Before the control just pressed in a dialog goes away: the focus stays in the dialog. */
export function keepDialogFocus() {
  document.activeElement?.closest<HTMLElement>(DIALOG)?.focus({ preventScroll: true });
}
