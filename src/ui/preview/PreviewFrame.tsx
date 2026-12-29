import type { ReactNode } from "react";
import classes from "./PreviewFrame.module.css";

const FRAME_WIDTHS = { wide: 1440, narrow: 390 } as const;

type PreviewFrameProps = {
  title: string;
  figmaNode: string;
  width: "wide" | "narrow" | number;
  draft?: boolean;
  children: ReactNode;
};

export function PreviewFrame({ title, figmaNode, width, draft, children }: PreviewFrameProps) {
  const pixels = typeof width === "number" ? width : FRAME_WIDTHS[width];
  return (
    <section className={classes.root}>
      <header className={classes.header}>
        <h3 className={classes.title}>{title}</h3>
        <span className={classes.meta}>
          Figma {figmaNode} · {`${pixels}px`}
        </span>
        {draft ? <span className={classes.draft}>Draft</span> : null}
      </header>
      <div className={classes.scroller}>
        <div className={classes.canvas} style={{ width: pixels }}>
          {children}
        </div>
      </div>
    </section>
  );
}
