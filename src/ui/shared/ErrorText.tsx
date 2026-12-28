import type { ReactNode } from "react";
import text from "./Text.module.css";

/** A line that says what went wrong, announced when it appears; `polite` waits for its turn. */
export function ErrorText({ children, polite }: { children: ReactNode; polite?: boolean }) {
  return (
    <span className={text.error} role={polite ? "status" : "alert"}>
      {children}
    </span>
  );
}
