// Figma CsaRoundCard 7:375: one delivery round and its single action.
import { Button } from "@mantine/core";
import { useId } from "react";
import card from "../../shared/Card.module.css";
import { StatusBadge } from "../../shared/StatusBadge";
import text from "../../shared/Text.module.css";
import classes from "./CsaRoundCard.module.css";

export type CsaRoundCardProps = {
  title: string;
  status: "open" | "readOnly" | "reselect";
  statusLabel: string;
  deadlineText: string;
  actionLabel: string;
  onAction: () => void;
};

export function CsaRoundCard({
  title,
  status,
  statusLabel,
  deadlineText,
  actionLabel,
  onAction,
}: CsaRoundCardProps) {
  const titleId = useId();
  return (
    <section className={card.card} data-state={status} aria-labelledby={titleId}>
      <span id={titleId} className={text.heading}>
        {title}
      </span>
      <StatusBadge
        compact
        tone={status === "reselect" ? "warning" : "success"}
        className={classes.status}
      >
        {statusLabel}
      </StatusBadge>
      <span className={`${text.caption} ${text.muted}`}>{deadlineText}</span>
      <Button
        fullWidth
        variant={status === "readOnly" ? "outline" : "filled"}
        aria-describedby={titleId}
        onClick={onAction}
      >
        {actionLabel}
      </Button>
    </section>
  );
}
