// Figma OrderCard 7:242. The whole card opens the order; the parent formats every text.
import { UnstyledButton } from "@mantine/core";
import card from "../../shared/Card.module.css";
import { StatusBadge } from "../../shared/StatusBadge";
import text from "../../shared/Text.module.css";
import { Thumbnail } from "../../shared/Thumbnail";
import stretched from "../../shared/StretchedTarget.module.css";
import classes from "./OrderCard.module.css";

export type OrderCardStatus = "pending" | "delivered" | "cancelled";

export type OrderCardProps = {
  code: string;
  status: OrderCardStatus;
  statusLabel: string;
  placedText: string;
  deliveryText: string;
  /** Order lines; only the first two are drawn. */
  items: { name: string; imageSrc?: string; imageAlt?: string; quantityText: string }[];
  /** How many lines are not drawn; pass it only when there are more than two. */
  moreText?: string;
  totalLabel: string;
  totalText: string;
  /** Accessible name of the card; code and status by default. */
  openLabel?: string;
  onOpen: () => void;
};

const TONES = { pending: "warning", delivered: "success", cancelled: "neutral" } as const;

export function OrderCard({
  code,
  status,
  statusLabel,
  placedText,
  deliveryText,
  items,
  moreText,
  totalLabel,
  totalText,
  openLabel,
  onOpen,
}: OrderCardProps) {
  return (
    <div className={`${card.card} ${classes.root}`} data-state={status}>
      <div className={classes.header}>
        {/* Its ::after covers the card, so the whole card is one click target. */}
        <UnstyledButton
          className={`${stretched.target} ${classes.open} ${text.label}`}
          aria-label={openLabel ?? `${code} ${statusLabel}`}
          onClick={onOpen}
        >
          {code}
        </UnstyledButton>
        <StatusBadge compact tone={TONES[status]}>
          {statusLabel}
        </StatusBadge>
      </div>
      <div className={`${classes.dates} ${text.caption} ${text.muted}`}>
        <span>{placedText}</span>
        <span>{deliveryText}</span>
      </div>
      <div className={classes.items}>
        {items.slice(0, 2).map((item, index) => (
          <div key={index} className={classes.item}>
            <Thumbnail className={classes.image} src={item.imageSrc} alt={item.imageAlt} />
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
