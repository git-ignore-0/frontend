// Figma Store / Default 33:1390 (Wide) and 33:1573 (Narrow): the banner over a filter sidebar and
// the results. Below 1280 px the sidebar and toolbar give way to `controls`.
// Needs an `nfv` query container above it (PageContainer).
import type { ReactNode } from "react";
import classes from "./StoreCatalogLayout.module.css";

export type StoreCatalogLayoutProps = {
  banner: ReactNode;
  /** From 1280 px: beside the results. */
  sidebar: ReactNode;
  /** From 1280 px: over the results. */
  toolbar: ReactNode;
  /** Below 1280 px: in place of the sidebar and toolbar. */
  controls: ReactNode;
  children: ReactNode;
};

export function StoreCatalogLayout({
  banner,
  sidebar,
  toolbar,
  controls,
  children,
}: StoreCatalogLayoutProps) {
  return (
    <div className={classes.root}>
      {banner}
      <div className={classes.controls}>{controls}</div>
      <div className={classes.columns}>
        <div className={classes.sidebar}>{sidebar}</div>
        <div className={classes.content}>
          <div className={classes.toolbar}>{toolbar}</div>
          {children}
        </div>
      </div>
    </div>
  );
}
