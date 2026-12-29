import type { ReactNode } from "react";
import classes from "./MediaSplit.module.css";

export type MediaSplitProps = {
  /** A picture placed out of the flow fills the column, as high as the text beside it. */
  media: ReactNode;
  /** One column, for a sheet: a dialog is outside every query container. */
  stacked: boolean;
  /**
   * Makes the block a keyboard stop with this name: a body without a button has none, and a long
   * text could not be scrolled.
   */
  stopLabel?: string;
  children: ReactNode;
};

/** What a wide `AdaptiveDialog` holds: a picture beside the text. */
export function MediaSplit({ media, stacked, stopLabel, children }: MediaSplitProps) {
  const stop = stopLabel ? { role: "group", "aria-label": stopLabel, tabIndex: 0 } : undefined;
  return (
    <div className={classes.root} data-stacked={stacked || undefined} {...stop}>
      <div className={classes.media}>{media}</div>
      <div className={classes.content}>{children}</div>
    </div>
  );
}
