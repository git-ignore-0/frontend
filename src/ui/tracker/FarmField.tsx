import text from "../shared/Text.module.css";
import { TitledCard } from "../shared/TitledCard";
import classes from "./FarmField.module.css";
import { MilestoneIcon, type MilestoneIconName } from "./MilestoneIcon";

export type FarmFieldProps = {
  title: string;
  description: string;
  /** Names the scrolling row. */
  label: string;
  farms: {
    id: string;
    name: string;
    icon: MilestoneIconName;
    /** Grows with the signups. */
    iconSize: number;
    progressLabel: string;
  }[];
};

/** All farms side by side, each as tall as it has grown. */
export function FarmField({ title, description, label, farms }: FarmFieldProps) {
  return (
    <TitledCard title={title} level={2}>
      <p className={`${text.caption} ${text.muted}`}>{description}</p>
      {/* Focusable, so that the keyboard can scroll it. */}
      <div className={classes.scroller} role="region" aria-label={label} tabIndex={0}>
        <ul className={classes.row}>
          {farms.map(({ id, name, icon, iconSize, progressLabel }) => (
            <li key={id} className={classes.farm} aria-label={progressLabel}>
              <span className={classes.stage}>
                <MilestoneIcon name={icon} size={iconSize} />
              </span>
              <span className={`${text.micro} ${text.muted} ${classes.name}`} title={name}>
                {name}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </TitledCard>
  );
}
