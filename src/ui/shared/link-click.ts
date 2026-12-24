import type { MouseEvent } from "react";

/** False for modified and non-primary clicks, which keep the browser's own link behaviour. */
export function isPlainPrimaryClick({ button, ctrlKey, metaKey, shiftKey, altKey }: MouseEvent) {
  return button === 0 && !ctrlKey && !metaKey && !shiftKey && !altKey;
}
