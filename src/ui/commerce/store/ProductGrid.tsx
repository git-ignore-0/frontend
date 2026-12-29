// The Store product grid: 5 columns, 4 below 1280 px, 2 below 768 px.
// Needs an `nfv` query container above it (PageContainer).
import type { ReactNode } from "react";
import classes from "./ProductGrid.module.css";

export type ProductGridProps = {
  /** The products shown are about to be replaced: greyed, and they take no press or focus. */
  busy?: boolean;
  children: ReactNode;
};

export function ProductGrid({ busy, children }: ProductGridProps) {
  return (
    <div className={classes.root} aria-busy={busy || undefined} inert={busy || undefined}>
      {children}
    </div>
  );
}
