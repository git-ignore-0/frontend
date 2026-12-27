// Figma "ListFooter" (386:279): the end of a list that loads by itself while the customer scrolls.
import { Button } from "@mantine/core";
import type { Ref } from "react";
import { ErrorText } from "./ErrorText";
import classes from "./ListFooter.module.css";
import { LiveMessage } from "./LiveMessage";
import text from "./Text.module.css";

export type ListFooterProps = {
  state: "idle" | "loading" | "error";
  labels: { loading: string; error: string; retry: string };
  onRetry: () => void;
  /**
   * The end of the list, watched to load the next part. Keep the footer mounted for as long as the
   * list is shown, also after the last part, so a retry that brings it does not lose the focus.
   */
  targetRef?: Ref<HTMLDivElement>;
};

export function ListFooter({ state, labels, onRetry, targetRef }: ListFooterProps) {
  return (
    <div ref={targetRef} className={classes.root} data-state={state} tabIndex={-1} data-list-end>
      <LiveMessage visible>
        {state === "loading" ? (
          <span className={`${classes.loading} ${text.label}`}>{labels.loading}</span>
        ) : null}
      </LiveMessage>
      {state === "error" ? (
        <>
          <span className={text.caption}>
            <ErrorText>{labels.error}</ErrorText>
          </span>
          <Button
            className={classes.retry}
            variant="outline"
            size="compact"
            miw={100}
            onClick={(event) => {
              // The button goes away; the focus stays at the end of the list.
              event.currentTarget
                .closest<HTMLElement>("[data-list-end]")
                ?.focus({ preventScroll: true });
              onRetry();
            }}
          >
            {labels.retry}
          </Button>
        </>
      ) : null}
    </div>
  );
}
