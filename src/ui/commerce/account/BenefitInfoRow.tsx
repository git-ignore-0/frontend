// Figma "Commerce / BenefitInfoRow" (378:307): a label and its value at the two ends.
import text from "../../shared/Text.module.css";
import classes from "./BenefitInfoRow.module.css";

export type BenefitInfoRowProps = { label: string; value: string };

export function BenefitInfoRow({ label, value }: BenefitInfoRowProps) {
  return (
    <dl className={classes.root}>
      <dt className={`${text.body} ${text.muted}`}>{label}</dt>
      <dd className={`${classes.value} ${text.label}`}>{value}</dd>
    </dl>
  );
}
