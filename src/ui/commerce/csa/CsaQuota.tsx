// Figma CsaQuota 7:353: the membership quota of one produce group in one delivery cycle. The bar
// repeats the three values below it, so screen readers skip it.
import { useId } from "react";
import { csaQuotaSegments, hundredths, type CsaQuotaValues } from "@/lib/csa-quota";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./CsaQuota.module.css";

const PARTS = ["remaining", "reserved", "used"] as const;

export type CsaQuotaProps = CsaQuotaValues & {
  groupLabel: string;
  cycleText: string;
  format: (value: number) => string;
  labels: { remaining: string; reserved: string; used: string; incomplete: string };
};

export function CsaQuota({ groupLabel, cycleText, format, labels, ...values }: CsaQuotaProps) {
  const titleId = useId();
  const segments = csaQuotaSegments(values);
  const state = !segments
    ? "incomplete"
    : // A quota of zero has nothing to be used up.
      segments.remaining + segments.reserved + segments.used === 0
      ? "unused"
      : segments.remaining === 0
        ? "exhausted"
        : segments.reserved === 0 && segments.used === 0
          ? "unused"
          : "available";
  return (
    <section
      className={`${card.card} ${classes.root}`}
      data-state={state}
      aria-labelledby={titleId}
    >
      <div className={classes.header}>
        <span id={titleId} className={text.label}>
          {groupLabel}
        </span>
        <span className={`${text.caption} ${text.muted}`}>{cycleText}</span>
      </div>
      {segments ? (
        <div className={classes.track} aria-hidden="true">
          {PARTS.filter((part) => segments[part] > 0).map((part) => (
            <span
              key={part}
              className={classes.segment}
              data-segment={part}
              style={{ width: `${segments[part] * 100}%` }}
            />
          ))}
        </div>
      ) : (
        <span className={`${text.caption} ${text.muted}`}>{labels.incomplete}</span>
      )}
      <dl className={classes.metrics}>
        {PARTS.map((part) => {
          // Unknown and negative values both read as unknown, as they do for the state.
          const value = hundredths(values[part]) === null ? null : values[part];
          return (
            <div key={part} className={classes.metric} data-part={part}>
              <dt className={`${classes.name} ${text.caption} ${text.muted}`}>
                <span className={classes.dot} aria-hidden="true" />
                {labels[part]}
              </dt>
              <dd
                className={`${text.heading} ${classes.value}`}
                data-empty={value === null || hundredths(value) === 0 || undefined}
              >
                {value === null ? "—" : format(value)}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
