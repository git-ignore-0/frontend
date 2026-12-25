// Figma "Commerce / PointsBalance" (378:262).
import text from "../../shared/Text.module.css";
import classes from "./PointsBalance.module.css";

export type PointsBalanceProps = { label: string; value: string; unit: string };

export function PointsBalance({ label, value, unit }: PointsBalanceProps) {
  return (
    <div className={classes.root}>
      <span className={`${text.caption} ${text.muted}`}>{label}</span>
      <span className={classes.line}>
        <span className={text.subheading}>{value}</span>
        <span className={text.caption}>{unit}</span>
      </span>
    </div>
  );
}
