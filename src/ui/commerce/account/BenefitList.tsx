// Figma "Commerce / List" (386:281) and "BenefitTransactionRow" (378:267, 378:273). The gift list
// (379:17441) is the same list with its items in columns.
import type { ReactNode } from "react";
import { BlockHeading } from "../../shared/BlockHeading";
import text from "../../shared/Text.module.css";
import classes from "./BenefitList.module.css";

export type BenefitListProps = {
  title?: string;
  /** `li` elements: `BenefitRow`, or cards such as `GiftItem`. */
  items: ReactNode;
  /** Shown in place of the rows when there are none. */
  empty?: ReactNode;
  footer?: ReactNode;
  /** `cards` sets items with their own surface in two columns, one below 768 px. */
  layout?: "rows" | "cards";
};

export function BenefitList({ title, items, empty, footer, layout = "rows" }: BenefitListProps) {
  return (
    <div className={classes.root} data-layout={layout} data-empty={empty ? true : undefined}>
      {title ? <BlockHeading>{title}</BlockHeading> : null}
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
