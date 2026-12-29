import { VisuallyHidden } from "@mantine/core";
import card from "../shared/Card.module.css";
import text from "../shared/Text.module.css";
import { MilestoneIcon, type MilestoneIconName } from "./MilestoneIcon";
import classes from "./MilestoneLegend.module.css";

export type MilestoneLegendProps = {
  label: string;
  items: {
    icon: MilestoneIconName;
    minimum: number;
    name: string;
    /** Read by screen readers after the name. */
    description: string;
    thresholdLabel: string;
  }[];
};

export function MilestoneLegend({ label, items }: MilestoneLegendProps) {
  return (
    <ul className={classes.root} aria-label={label}>
      {items.map(({ icon, minimum, name, description, thresholdLabel }) => (
        <li key={icon} className={`${card.card} ${card.raised} ${classes.item}`}>
          <span className={`${text.caption} ${classes.minimum}`} aria-hidden="true">
            {minimum}
          </span>
          <MilestoneIcon name={icon} size={18} />
          <span className={text.label}>{name}</span>
          <VisuallyHidden component="span">{`${description} ${thresholdLabel}`}</VisuallyHidden>
        </li>
      ))}
    </ul>
  );
}
