// What the customer tells the store about the order. Not in Figma: drawn from the TextInput 3:171.
import { Textarea } from "@mantine/core";
import { useId } from "react";
import { describedByAttributes } from "../../shared/described-by";
import { ErrorText } from "../../shared/ErrorText";
import text from "../../shared/Text.module.css";
import classes from "./OrderNoteField.module.css";

export type OrderNoteFieldProps = {
  /** Accessible name; the card around the field shows the same words. */
  label: string;
  value: string;
  /** How much of the allowed length is used. */
  countText: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function OrderNoteField({
  label,
  value,
  countText,
  error,
  disabled,
  onChange,
}: OrderNoteFieldProps) {
  const errorId = useId();
  return (
    <div>
      <Textarea
        aria-label={label}
        rows={3}
        value={value}
        disabled={disabled}
        error={Boolean(error)}
        attributes={describedByAttributes(error && errorId)}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      <div className={`${classes.foot} ${text.caption}`}>
        {error && (
          <span id={errorId}>
            <ErrorText>{error}</ErrorText>
          </span>
        )}
        <span className={`${classes.count} ${text.muted}`}>{countText}</span>
      </div>
    </div>
  );
}
