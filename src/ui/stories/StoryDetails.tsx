import type { ReactNode } from "react";
import { FallbackImage } from "../shared/FallbackImage";
import { QuoteIcon } from "../shared/icons";
import { MediaSplit } from "../shared/MediaSplit";
import quoteLook from "../shared/Quote.module.css";
import { StatusBadge } from "../shared/StatusBadge";
import text from "../shared/Text.module.css";
import type { StoryPicture, StoryTag } from "./StoryCard";
import classes from "./StoryDetails.module.css";

/**
 * The column is some 400px wide but up to 512px high, and a landscape picture fills that height: 16:10
 * is then 820px wide before its sides are cut off.
 */
const COLUMN_PICTURE = "820px";

export type StoryDetailsProps = {
  picture?: StoryPicture & { alt: string };
  tag: StoryTag;
  quote: string;
  name: string;
  byline: string;
  /** One column, for a sheet. */
  stacked: boolean;
  /** The `StoryText`, or a `DataState` in its place. */
  children: ReactNode;
};

/** What the dialog of a story holds. */
export function StoryDetails({
  picture,
  tag,
  quote,
  name,
  byline,
  stacked,
  children,
}: StoryDetailsProps) {
  return (
    <MediaSplit
      stacked={stacked}
      stopLabel={name}
      media={
        <FallbackImage
          className={classes.picture}
          src={picture?.src}
          srcSet={picture?.srcSet}
          sizes={stacked ? "100vw" : COLUMN_PICTURE}
          alt={picture?.alt ?? ""}
          fallback={
            <span className={classes.mark}>
              <QuoteIcon size={72} />
            </span>
          }
        />
      }
    >
      <h3 className={`${text.title} ${classes.name}`}>{name}</h3>
      <p className={`${text.body} ${text.muted} ${classes.text}`}>{byline}</p>
      <StatusBadge tone={tag.tone} compact className={classes.tag}>
        {tag.label}
      </StatusBadge>
      <blockquote className={`${quoteLook.quote} ${text.subheading}`}>{quote}</blockquote>
      {children}
    </MediaSplit>
  );
}

/** The whole story, with the line breaks it was written with. */
export function StoryText({ children }: { children: string }) {
  return <p className={`${text.body} ${classes.text} ${classes.story}`}>{children}</p>;
}
