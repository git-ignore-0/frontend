// Figma "Commerce / List" (386:281), "BenefitTransactionRow" (378:267, 378:273) and "ListFooter"
// (386:279). The gift list (379:17441) is the same list with its items in columns.
import { Button } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import { ErrorText } from "../../shared/ErrorText";
import { LiveMessage } from "../../shared/LiveMessage";
import text from "../../shared/Text.module.css";
import classes from "./BenefitList.module.css";

export type BenefitListProps = {
  title?: string;
  /** A line under the title. */
  summary?: ReactNode;
  /** `BenefitRow` elements. */
  items: ReactNode;
  /** Shown in place of the rows when there are none. */
  empty?: ReactNode;
  footer?: ReactNode;
  /** `cards` sets items with their own surface in two columns, one below 768 px. */
  layout?: "rows" | "cards";
};

export function BenefitList({
  title,
  summary,
  items,
  empty,
  footer,
  layout = "rows",
}: BenefitListProps) {
  return (
    <div className={classes.root} data-layout={layout}>
      {title ? <h3 className={`${classes.title} ${text.compactHeading}`}>{title}</h3> : null}
      {summary ? (
        <div className={`${classes.summary} ${text.caption} ${text.muted}`}>{summary}</div>
      ) : null}
      {empty ?? (
        // Safari drops the list role of a `ul` without markers.
        <ul className={`${classes.list} ${layout === "cards" ? classes.cards : ""}`} role="list">
          {items}
        </ul>
      )}
      {footer}
    </div>
  );
}

export type BenefitRowProps = {
  title: string;
  meta: string;
  amount?: string;
  /** Points earned are `gain`; the default is for points spent. */
  amountTone?: "gain" | "spend";
  badge?: ReactNode;
};

export function BenefitRow({ title, meta, amount, amountTone = "spend", badge }: BenefitRowProps) {
  return (
    <li className={classes.row}>
      <div className={classes.main}>
        <span className={text.label}>{title}</span>
        <span className={`${text.caption} ${text.muted}`}>{meta}</span>
      </div>
      {amount || badge ? (
        <div className={classes.end}>
          {badge}
          {amount ? (
            // Under a badge the amount steps back.
            <span
              className={`${classes.amount} ${badge ? `${text.caption} ${text.muted}` : text.label}`}
              data-tone={amountTone}
            >
              {amount}
            </span>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export type BenefitListFooterProps = {
  state: "idle" | "loading" | "error";
  labels: { loading: string; error: string; retry: string };
  onRetry: () => void;
  /**
   * The end of the list, watched to load the next part. Keep the footer mounted for as long as the
   * list is shown, also after the last part, so a retry that brings it does not lose the focus.
   */
  targetRef?: Ref<HTMLDivElement>;
};

export function BenefitListFooter({ state, labels, onRetry, targetRef }: BenefitListFooterProps) {
  return (
    <div ref={targetRef} className={classes.footer} data-state={state} tabIndex={-1} data-list-end>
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
