// Figma DeliveryDateSelector 7:208. Native radios drawn as chips, so arrow keys move the choice.
import { useId } from "react";
import { LiveMessage } from "../../shared/LiveMessage";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./DeliveryDateSelector.module.css";

export type DeliveryDateSelectorProps = {
  title: string;
  /** Accessible name of the radio group. */
  groupLabel: string;
  dates: { value: string; label: string; disabled?: boolean }[];
  value?: string;
  /** The chosen date can no longer be used; say why in `helperText`. */
  invalid?: boolean;
  helperText?: string;
  onChange: (value: string) => void;
};

export function DeliveryDateSelector({
  title,
  groupLabel,
  dates,
  value,
  invalid,
  helperText,
  onChange,
}: DeliveryDateSelectorProps) {
  const name = useId();
  const helperId = useId();
  return (
    <div className={card.card} data-state={invalid ? "invalid" : "ready"}>
      <span className={text.heading}>{title}</span>
      <div
        className={classes.dates}
        role="radiogroup"
        aria-label={groupLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={helperText ? helperId : undefined}
      >
        {dates.map((date) => (
          <label key={date.value} className={classes.option}>
            <input
              type="radio"
              className={classes.input}
              name={name}
              value={date.value}
              checked={date.value === value}
              disabled={date.disabled}
              onChange={() => onChange(date.value)}
            />
            <span className={`${classes.chip} ${text.caption}`}>{date.label}</span>
          </label>
        ))}
      </div>
      {helperText && (
        <span id={helperId} className={`${classes.helper} ${text.caption}`}>
          {helperText}
        </span>
      )}
      {/* A date that turns invalid is announced. */}
      <LiveMessage>{invalid ? helperText : ""}</LiveMessage>
    </div>
  );
}
