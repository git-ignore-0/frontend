// Figma RewardCard 8:812. Fills its grid cell, so the buttons of a row line up.
import { Button } from "@mantine/core";
import { useId } from "react";
import { FallbackImage } from "../../shared/FallbackImage";
import { softDisabled } from "../../shared/soft-disabled";
import { AccountIcon } from "../../shared/icons";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./RewardCard.module.css";

export type RewardCardProps = {
  title: string;
  pointsValue: string;
  pointsUnit: string;
  imageSrc?: string;
  /** Empty by default: the gift name under the picture already says what it is. */
  imageAlt?: string;
  /** Caption under the gift icon when there is no picture or it fails to load. */
  imageFallbackLabel: string;
  available: boolean;
  eligibilityText: string;
  redeemLabel: string;
  insufficientLabel: string;
  onRedeem: () => void;
};

export function RewardCard({
  title,
  pointsValue,
  pointsUnit,
  imageSrc,
  imageAlt = "",
  imageFallbackLabel,
  available,
  eligibilityText,
  redeemLabel,
  insufficientLabel,
  onRedeem,
}: RewardCardProps) {
  const titleId = useId();
  return (
    <div
      className={`${card.card} ${classes.root}`}
      data-state={available ? "available" : "insufficient"}
    >
      <div className={classes.media}>
        <FallbackImage
          className={classes.picture}
          src={imageSrc}
          alt={imageAlt}
          loading="lazy"
          fallback={
            <div className={`${classes.fallback} ${text.muted}`}>
              <AccountIcon icon="redeem" size={36} />
              <span className={text.caption}>{imageFallbackLabel}</span>
            </div>
          }
        />
      </div>
      <div className={classes.name}>
        <span id={titleId} className={`${classes.clamp} ${text.label}`}>
          {title}
        </span>
      </div>
      <div className={classes.points}>
        <span className={classes.value}>{pointsValue}</span>
        <span className={`${text.caption} ${text.muted}`}>{pointsUnit}</span>
      </div>
      <span className={`${classes.eligibility} ${text.caption}`}>{eligibilityText}</span>
      <Button
        fullWidth
        className={classes.action}
        aria-describedby={titleId}
        {...softDisabled(!available, onRedeem)}
      >
        {available ? redeemLabel : insufficientLabel}
      </Button>
    </div>
  );
}
