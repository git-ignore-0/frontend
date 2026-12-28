// The delivery dates of the checkout, Figma 289:17305. Native radios drawn as cells, so the arrow
// keys move the choice.
import { useId } from "react";
import { ErrorText } from "../../shared/ErrorText";
import text from "../../shared/Text.module.css";
import classes from "./DeliveryDateSelector.module.css";

export type DeliveryDateSelectorProps = {
  /** Accessible name of the radio group. */
  groupLabel: string;
  dates: {
    value: string;
    weekday: string;
    date: string;
    /** What is special about the date, such as a free delivery. */
    note?: string;
    /** Accessible name of the date. */
    label: string;
  }[];
  /** Without one, no date is chosen. */
  value?: string;
  disabled?: boolean;
  /** Why a date must be chosen again. */
  error?: string;
  onChange: (value: string) => void;
};

export function DeliveryDateSelector({
  groupLabel,
  dates,
  value,
  disabled,
  error,
  onChange,
}: DeliveryDateSelectorProps) {
  const name = useId();
  const errorId = useId();
  return (
    <>
      <div
        className={classes.dates}
        role="radiogroup"
        aria-label={groupLabel}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {dates.map(({ value: day, weekday, date, note, label }) => (
          <label key={day} className={classes.option}>
            <input
              type="radio"
              className={classes.input}
              name={name}
              value={day}
              aria-label={label}
              checked={day === value}
              disabled={disabled}
              onChange={() => onChange(day)}
            />
            <span className={classes.cell}>
              <span className={`${text.caption} ${text.muted}`}>{weekday}</span>
              <span className={`${classes.date} ${text.label}`}>{date}</span>
              <span className={`${classes.note} ${text.micro}`}>{note}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <div id={errorId}>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </>
  );
}
