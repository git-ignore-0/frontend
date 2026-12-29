import { Skeleton, VisuallyHidden } from "@mantine/core";
import card from "../shared/Card.module.css";
import text from "../shared/Text.module.css";
import classes from "./TrackerStats.module.css";

export type TrackerStatsProps = {
  /** Without a `value` a figure is still loading. */
  items: { id: string; label: string; value?: number }[];
  loadingLabel: string;
};

export function TrackerStats({ items, loadingLabel }: TrackerStatsProps) {
  return (
    <dl className={classes.root} aria-busy={items.some(({ value }) => value === undefined)}>
      {items.map(({ id, label, value }) => (
        <div key={id} className={`${card.card} ${card.raised} ${classes.item}`}>
          <dt className={`${text.caption} ${text.muted}`}>{label}</dt>
          <dd className={`${text.title} ${classes.value}`}>
            {value ?? (
              <>
                <Skeleton width={52} height={24} />
                <VisuallyHidden component="span">{loadingLabel}</VisuallyHidden>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
