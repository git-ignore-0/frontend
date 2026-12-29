// The head of the Store results (Figma 33:1390, Filtered 101:4278, Sorting 101:4471): the title
// with the count or the sort trigger, then the applied filters, products and states.
// Needs an `nfv` query container above it (PageContainer).
import { Loader, UnstyledButton } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import { LiveMessage } from "../../shared/LiveMessage";
import text from "../../shared/Text.module.css";
import classes from "./CatalogResults.module.css";

export type CatalogResultsProps = {
  title: string;
  /** For moving focus to the title; it is not in the tab order. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** Shown from 1280 px, and announced at every width. */
  countText?: string;
  /** Below 1280 px: the chosen sort as muted text that opens the sort sheet. */
  sort?: { label: string; expanded: boolean; onOpen: () => void };
  /** Takes the place of the count and the sort trigger. */
  progressText?: string;
  children: ReactNode;
};

export function CatalogResults({
  title,
  titleRef,
  countText,
  sort,
  progressText,
  children,
}: CatalogResultsProps) {
  return (
    <div className={classes.root}>
      <div className={classes.header}>
        <h2 ref={titleRef} className={classes.title} tabIndex={-1}>
          {title}
        </h2>
        <div className={classes.status}>
          {progressText ? (
            <span className={`${classes.progress} ${text.caption} ${text.muted}`}>
              <Loader size={14} color="currentColor" aria-hidden="true" />
              {progressText}
            </span>
          ) : null}
          <LiveMessage visible className={`${classes.count} ${text.caption} ${text.muted}`}>
            {progressText ? null : countText}
          </LiveMessage>
          {/* Only moved out of sight while sorting: unmounted, it would drop keyboard focus. */}
          {sort ? (
            <div className={progressText ? `${classes.sort} ${classes.parked}` : classes.sort}>
              <UnstyledButton
                className={`${classes.sortButton} ${text.caption} ${text.muted}`}
                aria-haspopup="dialog"
                aria-expanded={sort.expanded}
                onClick={sort.onOpen}
              >
                {sort.label}
              </UnstyledButton>
            </div>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}
