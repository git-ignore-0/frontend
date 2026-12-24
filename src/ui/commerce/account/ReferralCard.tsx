// Figma ReferralCard 8:861: Ready with a `code`, NoCode without.
import { Button } from "@mantine/core";
import { useId } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./ReferralCard.module.css";

export type ReferralCardProps = {
  code?: string;
  title: string;
  codeLabel: string;
  noCodeText: string;
  copyLabel: string;
  shareLabel: string;
  /** The screen writes to the clipboard and reports the result. */
  onCopy: () => void;
  onShare: () => void;
  pointsLabel: string;
  pointsValue: string;
};

export function ReferralCard({
  code,
  title,
  codeLabel,
  noCodeText,
  copyLabel,
  shareLabel,
  onCopy,
  onShare,
  pointsLabel,
  pointsValue,
}: ReferralCardProps) {
  const titleId = useId();
  return (
    <section className={card.card} data-state={code ? "ready" : "noCode"} aria-labelledby={titleId}>
      <span id={titleId} className={text.heading}>
        {title}
      </span>
      {code ? (
        <>
          <div className={classes.row}>
            <span className={text.muted}>{codeLabel}</span>
            <span className={text.label}>{code}</span>
          </div>
          <div className={classes.actions}>
            <Button variant="outline" className={classes.action} onClick={onCopy}>
              {copyLabel}
            </Button>
            <Button className={classes.action} onClick={onShare}>
              {shareLabel}
            </Button>
          </div>
        </>
      ) : (
        <span className={text.muted}>{noCodeText}</span>
      )}
      <div className={card.divider} aria-hidden="true" />
      <div className={classes.row}>
        <span className={text.muted}>{pointsLabel}</span>
        <span className={text.label}>{pointsValue}</span>
      </div>
    </section>
  );
}
