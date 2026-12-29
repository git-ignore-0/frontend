import { useId, type ReactNode } from "react";
import { BlockHeading } from "../shared/BlockHeading";
import { StatusBadge } from "../shared/StatusBadge";
import classes from "./WorkshopSection.module.css";

export type WorkshopSectionProps = {
  title: string;
  /** How many workshops there are, beside the title. */
  count: string;
  /** The `WorkshopCard`s, or a `DataState` without any. */
  children: ReactNode;
};

export function WorkshopSection({ title, count, children }: WorkshopSectionProps) {
  const id = useId();
  return (
    <section className={classes.root} aria-labelledby={id}>
      <div className={classes.heading}>
        <BlockHeading id={id} level={2}>
          {title}
        </BlockHeading>
        <StatusBadge tone="neutral" compact>
          {count}
        </StatusBadge>
      </div>
      {children}
    </section>
  );
}
