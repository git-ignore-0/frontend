// Figma "Section heading" of the account pages (149:4600 Wide, 149:4720 Narrow).
import type { ReactNode, Ref } from "react";
import classes from "./SectionHeading.module.css";

export type SectionHeadingProps = {
  title: string;
  /** At the right of the title. */
  action?: ReactNode;
  /** Lets a screen move the focus here when what had it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
};

/** The title of a page section. Needs an `nfv` query container above it. */
export function SectionHeading({ title, action, titleRef }: SectionHeadingProps) {
  return (
    <div className={classes.root}>
      <h2 className={classes.title} ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
        {title}
      </h2>
      {action}
    </div>
  );
}
