import { rem } from "@mantine/core";
import classes from "./MilestoneIcon.module.css";

export type MilestoneIconName = "seed" | "sprout" | "harvest" | "people";

const EMOJI = { seed: "🌰", sprout: "🌱", harvest: "🌳" };

/** The picture of a growth milestone. Its name is always beside it, so screen readers skip it. */
export function MilestoneIcon({ name, size }: { name: MilestoneIconName; size: number }) {
  return (
    <span className={classes.root} style={{ fontSize: rem(size) }} aria-hidden="true">
      {name === "people" ? (
        <>
          <span className={classes.child}>{EMOJI.sprout}</span>
          <span>{EMOJI.harvest}</span>
        </>
      ) : (
        EMOJI[name]
      )}
    </span>
  );
}
