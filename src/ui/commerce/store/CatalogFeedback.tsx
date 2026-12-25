// Figma "Sort failure / inline" (101:4777) above the Store grid and "Load more / feedback"
// (101:4914, 101:5047) under it: one line of text with the retry icon, or a loading button.
import { Button, VisuallyHidden } from "@mantine/core";
import { RetryActionIcon } from "../../shared/RetryActionIcon";
import text from "../../shared/Text.module.css";
import classes from "./CatalogFeedback.module.css";

export type CatalogFeedbackProps =
  /** `top` sits above the grid, from its start; `end` under it, centred. */
  | { at: "top" | "end"; message: string; retryLabel: string; onRetry: () => void }
  /** Read by screen readers; the button only shows the loader. */
  | { at: "end"; loadingLabel: string };

export function CatalogFeedback(props: CatalogFeedbackProps) {
  return (
    <div className={classes.root} data-at={props.at}>
      {"loadingLabel" in props ? (
        <>
          <VisuallyHidden component="span" role="status">
            {props.loadingLabel}
          </VisuallyHidden>
          <Button
            className={classes.loading}
            variant="default"
            loading
            aria-hidden="true"
            tabIndex={-1}
          />
        </>
      ) : (
        <>
          <span className={`${classes.message} ${text.caption}`} role="alert">
            {props.message}
          </span>
          <RetryActionIcon label={props.retryLabel} onClick={props.onRetry} />
        </>
      )}
    </div>
  );
}
