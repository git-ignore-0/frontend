// Figma OrderSummary 7:187. The rows come as data; the parent formats every amount.
import { useId } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./OrderSummary.module.css";

export type OrderSummaryLine = { label: string; value: string; tone?: "default" | "discount" };

export type OrderSummaryProps = {
  title: string;
  mode: "estimate" | "final";
  lines: OrderSummaryLine[];
  totalLabel: string;
  totalValue: string;
  note?: string;
};

function Row({ label, value, tone, className }: OrderSummaryLine & { className?: string }) {
  return (
    <div className={className ? `${classes.row} ${className}` : classes.row} data-tone={tone}>
      <dt className={text.muted}>{label}</dt>
      <dd className={`${classes.value} ${text.label}`}>{value}</dd>
    </div>
  );
}

export function OrderSummary({
  title,
  mode,
  lines,
  totalLabel,
  totalValue,
  note,
}: OrderSummaryProps) {
  const titleId = useId();
  return (
    <section className={card.card} data-state={mode} aria-labelledby={titleId}>
      <span id={titleId} className={text.heading}>
        {title}
      </span>
      <dl className={classes.list}>
        {lines.map((line, index) => (
          <Row key={index} {...line} />
        ))}
        <Row className={classes.total} label={totalLabel} value={totalValue} />
      </dl>
      {note && <span className={`${classes.note} ${text.caption} ${text.muted}`}>{note}</span>}
    </section>
  );
}
