// Figma OrderTimeline 8:590: only events that happened, in the order given (newest first).
import { CheckIcon, CloseIcon } from "../../shared/icons";
import classes from "./OrderTimeline.module.css";

export type OrderTimelineProps = {
  /** Accessible name of the list. */
  label: string;
  events: { label: string; timeText: string; tone?: "done" | "cancelled" }[];
};

export function OrderTimeline({ label, events }: OrderTimelineProps) {
  return (
    <ol className={classes.root} aria-label={label}>
      {events.map((event, index) => {
        const tone = event.tone ?? "done";
        return (
          <li key={index} className={classes.item} data-state={tone}>
            <span className={classes.rail} aria-hidden="true">
              <span className={classes.marker}>
                {/* 1.4px strokes of the Figma 14px icons, in viewBox units. */}
                {tone === "done" ? (
                  <CheckIcon size={14} strokeWidth={2.4} />
                ) : (
                  <CloseIcon size={14} strokeWidth={2.4} />
                )}
              </span>
              {index < events.length - 1 && <span className={classes.connector} />}
            </span>
            <span className={classes.content}>
              <span className={classes.label}>{event.label}</span>
              <span className={classes.time}>{event.timeText}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
