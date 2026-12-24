// Figma AddressCard 7:255: Ready with an `address`, Empty without.
import { Button } from "@mantine/core";
import { useId } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./AddressCard.module.css";

export type AddressCardProps = {
  /** Shown as given: the screen masks the phone number. */
  address?: { recipient: string; phone: string; lines: string[] };
  labels: { title: string; emptyText: string; editLabel: string; addLabel: string };
  onEdit: () => void;
  onAdd: () => void;
};

export function AddressCard({ address, labels, onEdit, onAdd }: AddressCardProps) {
  const titleId = useId();
  return (
    <section
      className={card.card}
      data-state={address ? "ready" : "empty"}
      aria-labelledby={titleId}
    >
      <span id={titleId} className={text.heading}>
        {labels.title}
      </span>
      {address ? (
        <>
          <span className={text.label}>{address.recipient}</span>
          <span className={`${text.caption} ${text.muted}`}>{address.phone}</span>
          <div className={`${classes.lines} ${text.muted}`}>
            {address.lines.map((line, index) => (
              <span key={index}>{line}</span>
            ))}
          </div>
          <Button variant="outline" className={classes.action} onClick={onEdit}>
            {labels.editLabel}
          </Button>
        </>
      ) : (
        <>
          <span className={text.muted}>{labels.emptyText}</span>
          <Button className={classes.action} onClick={onAdd}>
            {labels.addLabel}
          </Button>
        </>
      )}
    </section>
  );
}
