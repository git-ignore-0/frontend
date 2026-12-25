// The Referral tab (Figma 379:18035, 404:22070, 404:22088): what an invitation earns and the
// customer's code, how it works, and the conditions.
import { Button, Divider } from "@mantine/core";
import { BlockHeading } from "../../shared/BlockHeading";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./ReferralProgram.module.css";

export type ReferralProgramProps = {
  title: string;
  rewards: { points: string; description: string }[];
  codeLabel: string;
  /** Without one, `noCodeText` stands in its place and nothing can be copied or shared. */
  code?: string;
  noCodeText: string;
  copyLabel: string;
  shareLabel: string;
  onCopy: () => void;
  onShare: () => void;
};

/** Needs an `nfv` query container above it. */
export function ReferralProgram({
  title,
  rewards,
  codeLabel,
  code,
  noCodeText,
  copyLabel,
  shareLabel,
  onCopy,
  onShare,
}: ReferralProgramProps) {
  return (
    <section className={classes.program}>
      <BlockHeading>{title}</BlockHeading>
      <dl className={classes.list}>
        {rewards.map(({ points, description }) => (
          <div key={points} className={classes.reward}>
            <dt className={`${classes.points} ${text.compactHeading}`}>{points}</dt>
            <dd className={text.body}>{description}</dd>
          </div>
        ))}
      </dl>
      <Divider />
      <BlockHeading>{codeLabel}</BlockHeading>
      {code ? (
        <div className={classes.codeLine}>
          <span className={`${classes.code} ${text.subheading}`}>{code}</span>
          <div className={classes.actions}>
            <Button variant="outline" miw={104} onClick={onCopy}>
              {copyLabel}
            </Button>
            <Button miw={104} onClick={onShare}>
              {shareLabel}
            </Button>
          </div>
        </div>
      ) : (
        <p className={`${classes.line} ${text.body} ${text.muted}`}>{noCodeText}</p>
      )}
    </section>
  );
}

export type ReferralStepsProps = {
  title: string;
  description: string;
  steps: { title: string; description: string }[];
};

export function ReferralSteps({ title, description, steps }: ReferralStepsProps) {
  return (
    <section className={`${card.card} ${card.raised} ${classes.steps}`}>
      <BlockHeading>{title}</BlockHeading>
      <p className={`${classes.line} ${text.body} ${text.muted}`}>{description}</p>
      {/* Safari drops the list role of an `ol` without markers. */}
      <ol className={classes.list} role="list">
        {steps.map((step, index) => (
          <li key={step.title} className={classes.step}>
            <span className={`${classes.number} ${text.compactHeading}`} aria-hidden>
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className={classes.stepText}>
              <span className={text.label}>{step.title}</span>
              <span className={`${text.body} ${text.muted}`}>{step.description}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export type ReferralConditionsProps = { title: string; conditions: string[] };

export function ReferralConditions({ title, conditions }: ReferralConditionsProps) {
  return (
    <section className={`${card.card} ${card.raised} ${classes.conditions}`}>
      <BlockHeading>{title}</BlockHeading>
      <ol className={classes.numbered}>
        {conditions.map((condition) => (
          <li key={condition}>{condition}</li>
        ))}
      </ol>
    </section>
  );
}
