// Figma OrderCard 7:242. The whole card opens the order; the parent formats every text.
import { UnstyledButton } from "@mantine/core";
import type { MouseEvent } from "react";
import type { NfvBadgeTone } from "../../theme/components";
import card from "../../shared/Card.module.css";
import { isPlainPrimaryClick } from "../../shared/link-click";
import { StatusBadge } from "../../shared/StatusBadge";
import text from "../../shared/Text.module.css";
import { Thumbnail } from "../../shared/Thumbnail";
import stretched from "../../shared/StretchedTarget.module.css";
import classes from "./OrderCard.module.css";

export type OrderCardProps = {
  code: string;
  statusTone: NfvBadgeTone;
  statusLabel: string;
  placedText: string;
  deliveryText: string;
  /** Something the customer should know about the order, such as where its return stands. */
  note?: string;
  /** The order lines to draw; Figma shows two at most. */
  items: { name: string; imageSrc?: string; quantityText: string }[];
  /** How many lines are not drawn. */
  moreText?: string;
  totalLabel: string;
  totalText: string;
  /** The order's page; pressing anywhere on the card follows it. */
  href: string;
  /** Unmodified primary clicks only: call `preventDefault()` to open the order in the app. */
  onOpen: (event: MouseEvent) => void;
};

export function OrderCard({
  code,
  statusTone,
  statusLabel,
  placedText,
  deliveryText,
  note,
  items,
  moreText,
  totalLabel,
  totalText,
  href,
  onOpen,
}: OrderCardProps) {
  return (
    <div className={`${card.card} ${card.raised} ${classes.root}`} data-state={statusTone}>
      <div className={classes.header}>
        {/* Its ::after covers the card, so the whole card is one click target. */}
        <UnstyledButton
          className={`${stretched.target} ${classes.open} ${text.label}`}
          component="a"
          href={href}
          aria-label={`${code} ${statusLabel}`}
          onClick={(event: MouseEvent) => {
            if (isPlainPrimaryClick(event)) onOpen(event);
          }}
        >
          {code}
        </UnstyledButton>
        <StatusBadge compact tone={statusTone}>
          {statusLabel}
        </StatusBadge>
      </div>
      <div className={`${classes.dates} ${text.caption} ${text.muted}`}>
        <span>{placedText}</span>
        <span>{deliveryText}</span>
      </div>
      {note && <span className={`${text.caption} ${text.muted}`}>{note}</span>}
      <div className={classes.items}>
        {items.map((item, index) => (
          <div key={index} className={classes.item}>
            <Thumbnail className={classes.image} src={item.imageSrc} />
            <div className={classes.details}>
              <span className={text.label}>{item.name}</span>
              <span className={`${text.caption} ${text.muted}`}>{item.quantityText}</span>
            </div>
          </div>
        ))}
        {moreText && <span className={`${text.caption} ${text.muted}`}>{moreText}</span>}
      </div>
      <div className={card.divider} />
      <div className={classes.total}>
        <span className={text.muted}>{totalLabel}</span>
        <span className={text.label}>{totalText}</span>
      </div>
    </div>
  );
}
