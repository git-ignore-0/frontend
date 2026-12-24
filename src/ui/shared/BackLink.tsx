// Figma BackLink 169:7514. The label names the destination.
import type { MouseEvent } from "react";
import classes from "./BackLink.module.css";
import { ChevronIcon } from "./icons";
import { isPlainPrimaryClick } from "./link-click";

export type BackLinkProps = {
  label: string;
  href: string;
  /**
   * Called for unmodified primary clicks only. Call `event.preventDefault()` to navigate in-app;
   * otherwise the link follows its `href`.
   */
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
};

export function BackLink({ label, href, onClick }: BackLinkProps) {
  return (
    <a
      className={classes.root}
      href={href}
      onClick={(event) => {
        if (isPlainPrimaryClick(event)) onClick?.(event);
      }}
    >
      <ChevronIcon direction="left" size={16} />
      {label}
    </a>
  );
}
