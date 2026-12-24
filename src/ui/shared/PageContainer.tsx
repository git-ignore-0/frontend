import type { ReactNode } from "react";
import layout from "./Layout.module.css";
import classes from "./PageContainer.module.css";

export function PageContainer({
  children,
  className,
  as: Element = "div",
  spacing,
}: {
  children: ReactNode;
  /** For the full-width outer element, e.g. a background band. */
  className?: string;
  as?: "div" | "section" | "footer" | "header";
  /** "page" adds the page's top and bottom padding. */
  spacing?: "page";
}) {
  return (
    <Element className={className ? `${classes.container} ${className}` : classes.container}>
      <div className={spacing === "page" ? `${layout.gutter} ${classes.page}` : layout.gutter}>
        {children}
      </div>
    </Element>
  );
}
