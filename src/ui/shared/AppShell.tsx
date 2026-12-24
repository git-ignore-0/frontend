import type { ReactNode } from "react";
import classes from "./AppShell.module.css";

export function AppShell({
  header,
  footer,
  children,
  contentClassName,
  contentAs: Content = "main",
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  contentClassName?: string;
  /** `div` for a screen that renders its own `main`, so the landmarks are not nested. */
  contentAs?: "main" | "div";
}) {
  return (
    <div className={classes.root}>
      <div className={classes.header}>{header}</div>
      <Content className={contentClassName ? `${classes.main} ${contentClassName}` : classes.main}>
        {children}
      </Content>
      {footer}
    </div>
  );
}
