// A polite live region that is always mounted: a region added together with its text is not
// reliably read, so components keep this one and change only what is inside it.
import { VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";

export type LiveMessageProps = {
  children?: ReactNode;
  /** Shown on screen as well; otherwise only screen readers get it. */
  visible?: boolean;
  id?: string;
  className?: string;
};

export function LiveMessage({ children, visible, id, className }: LiveMessageProps) {
  return visible ? (
    <div id={id} className={className} aria-live="polite">
      {children}
    </div>
  ) : (
    <VisuallyHidden component="span" id={id} className={className} aria-live="polite">
      {children}
    </VisuallyHidden>
  );
}
