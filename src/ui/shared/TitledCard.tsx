import { useId, type ReactNode } from "react";
import { BlockHeading, type BlockHeadingProps } from "./BlockHeading";
import card from "./Card.module.css";
import classes from "./TitledCard.module.css";

export type TitledCardProps = {
  title: string;
  level?: BlockHeadingProps["level"];
  titleRef?: BlockHeadingProps["titleRef"];
  /** At the right of the title. */
  aside?: ReactNode;
  className?: string;
  /** For the rules of `className`. */
  "data-tone"?: string;
  children: ReactNode;
};

/** A raised card that is a section named by its title. */
export function TitledCard({
  title,
  level,
  titleRef,
  aside,
  className = "",
  children,
  "data-tone": tone,
}: TitledCardProps) {
  const id = useId();
  return (
    <section
      className={`${card.card} ${card.raised} ${classes.card} ${className}`}
      data-tone={tone}
      aria-labelledby={id}
    >
      <div className={classes.heading}>
        <BlockHeading id={id} level={level} titleRef={titleRef}>
          {title}
        </BlockHeading>
        {aside}
      </div>
      {children}
    </section>
  );
}
