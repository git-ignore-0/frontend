// The titles inside an account page section (Figma "Lịch sử điểm" in 386:281, "Danh sách quà" in
// 379:17441, and the Referral blocks 379:18035, 402:22731, 404:22070).
import type { ReactNode, Ref } from "react";
import classes from "./BlockHeading.module.css";

export type BlockHeadingProps = {
  children: ReactNode;
  /** Names the section it heads. */
  id?: string;
  /** Lets a screen move the focus here when what had it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** 2 directly below the page's title. */
  level?: 2 | 3;
};

/** The title of a block, below a `SectionHeading` unless `level` says otherwise. */
export function BlockHeading({ children, id, titleRef, level = 3 }: BlockHeadingProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <Heading id={id} className={classes.root} ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
      {children}
    </Heading>
  );
}
