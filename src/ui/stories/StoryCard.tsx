import { Button, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { useId, type ReactNode } from "react";
import card from "../shared/Card.module.css";
import { QuoteIcon } from "../shared/icons";
import { StatusBadge } from "../shared/StatusBadge";
import stretched from "../shared/StretchedTarget.module.css";
import text from "../shared/Text.module.css";
import { Thumbnail } from "../shared/Thumbnail";
import type { NfvBadgeTone } from "../theme/components";
import classes from "./StoryCard.module.css";

/** `StoryCard`s below each other, or side by side where there is room. */
export function StoryList({ children }: { children: ReactNode }) {
  return <ul className={classes.list}>{children}</ul>;
}

/** A `StoryList` under a title for screen readers. */
export function StoryGrid({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section className={classes.section} aria-labelledby={titleId}>
      <VisuallyHidden component="h2" id={titleId}>
        {title}
      </VisuallyHidden>
      <StoryList>{children}</StoryList>
    </section>
  );
}

/** `srcSet` holds other sizes of the same picture. */
export type StoryPicture = { src: string; srcSet?: string };

/** Who tells the story, as a badge. */
export type StoryTag = { tone: NfvBadgeTone; label: string };

export type StoryCardProps = {
  /**
   * `feature`: the whole width of the list, with the picture beside a large quote.
   * `row`: small, with the picture at the left and no visible button.
   */
  layout?: "feature" | "card" | "row";
  picture?: StoryPicture;
  /** How wide a `card` draws its picture, when it is not one of the page's columns. */
  pictureSizes?: string;
  /** Not drawn by `row`. */
  tag: StoryTag;
  quote: string;
  name: string;
  byline: string;
  /** `button` is the text on the button of a `card`; `open` names the control, with the person. */
  labels: { button: string; open: string };
  /** Gets the button, to give the focus back to it. */
  onOpen: (opener: HTMLButtonElement) => void;
};

const COLUMN = "(min-width: 1280px) 420px, (min-width: 768px) 50vw, 100vw";
/** Of the height the picture gets beside a long quote. */
const FEATURE = "(min-width: 768px) 320px, 100vw";

/** One story of a `StoryList` or a `StoryGrid`. A press anywhere on it opens the story. */
export function StoryCard({
  layout = "card",
  picture,
  pictureSizes = layout === "feature" ? FEATURE : COLUMN,
  tag,
  quote,
  name,
  byline,
  labels,
  onOpen,
}: StoryCardProps) {
  const row = layout === "row";
  const open = {
    "aria-label": labels.open,
    onClick: (event: { currentTarget: HTMLButtonElement }) => onOpen(event.currentTarget),
  };
  const person = (
    <div className={classes.person}>
      <h3 className={`${text.compactHeading} ${classes.name}`} title={name}>
        {row ? (
          <UnstyledButton className={`${stretched.target} ${classes.nameButton}`} {...open}>
            {name}
          </UnstyledButton>
        ) : (
          name
        )}
      </h3>
      <p className={`${text.caption} ${text.muted} ${classes.byline}`}>{byline}</p>
    </div>
  );
  const words = (
    <p className={`${text.body} ${classes.quote}`}>
      <q>{quote}</q>
    </p>
  );
  const button = !row && (
    <Button className={`${stretched.target} ${classes.open}`} size="compact" {...open}>
      {labels.button}
    </Button>
  );
  return (
    <li className={`${card.card} ${card.raised} ${classes.root}`} data-layout={layout}>
      <div className={classes.media}>
        {/* The name beside it says whom the picture shows. */}
        <Thumbnail
          className={classes.picture}
          src={picture?.src}
          srcSet={picture?.srcSet}
          sizes={row ? "72px" : pictureSizes}
        >
          <span className={classes.mark}>
            <QuoteIcon size={row ? 24 : 40} />
          </span>
        </Thumbnail>
        {!row && (
          <StatusBadge tone={tag.tone} compact className={classes.tag}>
            {tag.label}
          </StatusBadge>
        )}
      </div>
      <div className={classes.copy}>
        {layout === "feature" ? (
          <>
            {words}
            <div className={classes.footer}>
              {person}
              {button}
            </div>
          </>
        ) : (
          <>
            {person}
            {words}
            {button}
          </>
        )}
      </div>
    </li>
  );
}
