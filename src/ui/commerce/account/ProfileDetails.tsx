// Figma "Profile information" (149:4604 Wide, 149:4724 Narrow).
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./ProfileDetails.module.css";

export type ProfileDetailsProps = {
  /** `missing`: `value` is the text for a detail the customer has not given. */
  items: { label: string; value: string; missing?: boolean }[];
};

export function ProfileDetails({ items }: ProfileDetailsProps) {
  return (
    <dl className={`${card.card} ${card.large} ${classes.root}`}>
      {items.map(({ label, value, missing }) => (
        <div key={label} className={classes.item}>
          <dt className={`${text.caption} ${text.muted}`}>{label}</dt>
          <dd className={missing ? `${classes.value} ${text.muted}` : classes.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
