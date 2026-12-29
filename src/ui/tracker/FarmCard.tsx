import { Button, Progress, VisuallyHidden } from "@mantine/core";
import { useId, type ReactNode } from "react";
import card from "../shared/Card.module.css";
import { ChevronIcon } from "../shared/icons";
import { StatusBadge } from "../shared/StatusBadge";
import text from "../shared/Text.module.css";
import { Thumbnail } from "../shared/Thumbnail";
import classes from "./FarmCard.module.css";
import { MilestoneIcon, type MilestoneIconName } from "./MilestoneIcon";

/** The farm cards, under a title for screen readers. */
export function FarmGrid({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section className={classes.section} aria-labelledby={titleId}>
      <VisuallyHidden component="h2" id={titleId}>
        {title}
      </VisuallyHidden>
      <ul className={classes.grid}>{children}</ul>
    </section>
  );
}

export type FarmCardProps = {
  name: string;
  location: string;
  photo?: { src: string; alt: string };
  milestone: { icon: MilestoneIconName; label: string };
  /** Names the star of a farm at the highest milestone; none without it. */
  leaderLabel?: string;
  sixMonths: { value: number; goal: string; label: string };
  oneMonth: { value: number; label: string };
  progress: {
    percent: number;
    label: string;
    /** `at` is the place on the bar in percent. */
    marks: { value: number; at: number; reached: boolean }[];
  };
  note: string;
  openLabel: string;
  openAriaLabel: string;
  /** Gets the button, to give the focus back to it. */
  onOpen: (opener: HTMLButtonElement) => void;
};

/** One farm of a `FarmGrid`. */
export function FarmCard({
  name,
  location,
  photo,
  milestone,
  leaderLabel,
  sixMonths,
  oneMonth,
  progress,
  note,
  openLabel,
  openAriaLabel,
  onOpen,
}: FarmCardProps) {
  return (
    <li className={`${card.card} ${card.raised}`}>
      <div className={classes.header}>
        <Thumbnail className={classes.photo} src={photo?.src} alt={photo?.alt}>
          <MilestoneIcon name={milestone.icon} size={28} />
        </Thumbnail>
        <div className={classes.heading}>
          <h3 className={`${text.compactHeading} ${classes.name}`} title={name}>
            {name}
          </h3>
          {location && (
            <p className={`${text.caption} ${text.muted} ${classes.text}`}>{location}</p>
          )}
        </div>
        {leaderLabel && (
          <span className={classes.star} role="img" aria-label={leaderLabel}>
            ⭐
          </span>
        )}
      </div>
      <StatusBadge tone="success" compact className={classes.milestone}>
        <MilestoneIcon name={milestone.icon} size={14} /> {milestone.label}
      </StatusBadge>
      <div className={classes.counts}>
        <div>
          <p className={classes.count}>
            <strong className={`${text.title} ${classes.value}`}>{sixMonths.value}</strong>
            <span className={`${text.caption} ${text.muted}`}>{sixMonths.goal}</span>
          </p>
          <p className={`${text.caption} ${text.muted} ${classes.text}`}>{sixMonths.label}</p>
        </div>
        <div className={classes.end}>
          <p className={classes.count}>
            <strong className={`${text.title} ${classes.value}`}>{oneMonth.value}</strong>
          </p>
          <p className={`${text.caption} ${text.muted} ${classes.text}`}>{oneMonth.label}</p>
        </div>
      </div>
      <div>
        <Progress className={classes.track} value={progress.percent} aria-label={progress.label} />
        <ol className={classes.marks} aria-hidden="true">
          {progress.marks.map(({ value, at, reached }) => (
            <li
              key={value}
              className={`${text.micro} ${classes.mark}`}
              data-reached={reached || undefined}
              style={{ left: `${at}%` }}
            >
              {value}
            </li>
          ))}
        </ol>
      </div>
      <p className={`${text.caption} ${text.muted} ${classes.text}`}>{note}</p>
      <Button
        className={classes.open}
        size="compact"
        rightSection={<ChevronIcon direction="right" size={16} />}
        aria-label={openAriaLabel}
        onClick={(event) => onOpen(event.currentTarget)}
      >
        {openLabel}
      </Button>
    </li>
  );
}
