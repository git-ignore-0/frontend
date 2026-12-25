// Figma "Commerce / RewardListItem" (396:318) and the gift summary of GiftModal (379:20431).
import { Button } from "@mantine/core";
import { useId } from "react";
import { FallbackImage } from "../../shared/FallbackImage";
import { AccountIcon } from "../../shared/icons";
import text from "../../shared/Text.module.css";
import classes from "./GiftItem.module.css";

type GiftProps = {
  title: string;
  /** With its unit, e.g. "100 điểm". */
  points: string;
  imageSrc?: string;
};

type GiftContentProps = GiftProps & { titleId?: string; shortId?: string; shortText?: string };

/** The picture, or the gift icon, beside the name and the price. */
function GiftContent({ title, points, imageSrc, titleId, shortId, shortText }: GiftContentProps) {
  return (
    <>
      <div className={`${classes.media} ${text.muted}`}>
        {/* The name beside it says what the picture shows. */}
        <FallbackImage
          className={classes.picture}
          src={imageSrc}
          alt=""
          loading="lazy"
          fallback={<AccountIcon icon="redeem" size={36} />}
        />
      </div>
      <div className={classes.main}>
        <span id={titleId} className={`${classes.name} ${text.body}`}>
          {title}
        </span>
        <span className={`${classes.points} ${text.subheading}`}>{points}</span>
        {shortText ? (
          <span id={shortId} className={`${text.caption} ${text.muted}`}>
            {shortText}
          </span>
        ) : null}
      </div>
    </>
  );
}

export function GiftSummary(props: GiftProps) {
  return (
    <div className={classes.summary}>
      <GiftContent {...props} />
    </div>
  );
}

export type GiftItemProps = GiftProps & {
  /** Why it cannot be redeemed. */
  shortText?: string;
  redeemLabel: string;
  available: boolean;
  /** Gets the pressed button, to give the focus back to. */
  onRedeem: (button: HTMLButtonElement) => void;
};

/** A list item: put it in a `ul`. */
export function GiftItem({ shortText, redeemLabel, available, onRedeem, ...gift }: GiftItemProps) {
  const titleId = useId();
  const shortId = useId();
  return (
    <li className={classes.item}>
      <GiftContent {...gift} titleId={titleId} shortId={shortId} shortText={shortText} />
      <Button
        className={classes.action}
        miw={96}
        // Several items share the button text; the gift name tells them apart.
        aria-describedby={shortText ? `${titleId} ${shortId}` : titleId}
        // Like `softDisabled`, which passes no event: it keeps the focus and can be read.
        data-disabled={!available || undefined}
        aria-disabled={!available || undefined}
        onClick={(event) => {
          if (available) onRedeem(event.currentTarget);
        }}
      >
        {redeemLabel}
      </Button>
    </li>
  );
}
