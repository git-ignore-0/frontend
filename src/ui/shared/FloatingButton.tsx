import { Button } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./FloatingButton.module.css";

export type FloatingButtonProps = {
  /** The bottom corner of the window it stays in. */
  side: "left" | "right";
  variant: "filled" | "outline";
  icon: ReactNode;
  label: string;
  /** Below 768 px only the icon shows; the label stays for screen readers. */
  iconOnlyWhenNarrow?: boolean;
  /** Leaves room for another floating button below. */
  raised?: boolean;
} & (
  | { href: string }
  | {
      /** The dialog it opens is on screen. */
      expanded: boolean;
      /** Gets the button, to give the focus back to it. */
      onOpen: (opener: HTMLButtonElement) => void;
    }
);

/** A button that stays in a corner of the window, below every dialog and drawer. */
export function FloatingButton({
  side,
  variant,
  icon,
  label,
  iconOnlyWhenNarrow,
  raised,
  ...action
}: FloatingButtonProps) {
  const shared = {
    className: classes.root,
    size: "lg",
    variant,
    "data-side": side,
    "data-raised": raised || undefined,
    "data-icon-only": iconOnlyWhenNarrow || undefined,
    "aria-label": iconOnlyWhenNarrow ? label : undefined,
    children: (
      <span className={classes.content}>
        {icon}
        <span className={classes.text}>{label}</span>
      </span>
    ),
  };
  return "href" in action ? (
    <Button component="a" href={action.href} {...shared} />
  ) : (
    <Button
      aria-haspopup="dialog"
      aria-expanded={action.expanded}
      onClick={(event) => action.onOpen(event.currentTarget)}
      {...shared}
    />
  );
}
