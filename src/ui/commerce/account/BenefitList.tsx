// Figma "Commerce / List" (386:281) and "BenefitTransactionRow" (378:267, 378:273). The gift list
// (379:17441) is the same list with its items in columns.
import { UnstyledButton } from "@mantine/core";
import type { MouseEvent, ReactNode } from "react";
import { BlockHeading } from "../../shared/BlockHeading";
import { ChevronIcon } from "../../shared/icons";
import { isPlainPrimaryClick } from "../../shared/link-click";
import stretched from "../../shared/StretchedTarget.module.css";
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
  /** The page of what the row is about; pressing anywhere on the row follows it. */
  link?: {
    href: string;
    /** Unmodified primary clicks only: call `preventDefault()` to open the page in the app. */
    onOpen: (event: MouseEvent) => void;
  };
};

export function BenefitRow({
  title,
  meta,
  amount,
  amountTone = "spend",
  badge,
  link,
}: BenefitRowProps) {
  return (
    <li className={classes.row}>
      <div className={classes.main}>
        {link ? (
          // Its ::after covers the row, so the whole row is one click target.
          <UnstyledButton
            className={`${stretched.target} ${classes.open} ${text.label}`}
            component="a"
            href={link.href}
            onClick={(event: MouseEvent) => {
              if (isPlainPrimaryClick(event)) link.onOpen(event);
            }}
          >
            {title}
          </UnstyledButton>
        ) : (
          <span className={text.label}>{title}</span>
        )}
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
      {link && <ChevronIcon direction="right" />}
    </li>
  );
}
