import type { ReactNode } from "react";
import text from "./Text.module.css";

/** A line that says what went wrong, announced when it appears. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <span className={text.error} role="alert">
      {children}
    </span>
  );
}
