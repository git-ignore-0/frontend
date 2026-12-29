import { Button } from "@mantine/core";
import type { ReactNode } from "react";
import card from "../shared/Card.module.css";
import { ExternalIcon } from "../shared/icons";
import { newTabProps } from "../shared/links";
import text from "../shared/Text.module.css";
import classes from "./WorkshopFacts.module.css";

export type WorkshopFactsProps = {
  /** Names the card for screen readers. */
  label: string;
  items: { id: string; label: string; value: ReactNode }[];
  /** The registration page, on another site; none while registration is closed. */
  register?: { href: string; label: string; ariaLabel: string };
};

/** The card beside a workshop's text. */
export function WorkshopFacts({ label, items, register }: WorkshopFactsProps) {
  return (
    <aside className={`${card.card} ${card.large} ${card.raised}`} aria-label={label}>
      <dl className={classes.list}>
        {items.map((item) => (
          <div key={item.id} className={classes.item}>
            <dt className={`${text.caption} ${text.muted}`}>{item.label}</dt>
            <dd className={`${text.label} ${classes.value}`}>{item.value}</dd>
          </div>
        ))}
      </dl>
      {register && (
        <Button
          component="a"
          href={register.href}
          fullWidth
          rightSection={<ExternalIcon />}
          aria-label={register.ariaLabel}
          {...newTabProps(true)}
        >
          {register.label}
        </Button>
      )}
    </aside>
  );
}
