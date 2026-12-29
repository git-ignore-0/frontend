// Figma WeightInput 7:57. Only a well-formed weight can be typed; the parent parses and validates.
import { TextInput } from "@mantine/core";
import type { ChangeEvent, ClipboardEvent } from "react";
import { weightDraft } from "@/lib/weight-draft";
import { describedByAttributes } from "../../shared/described-by";
import classes from "./WeightInput.module.css";

export type WeightInputProps = {
  value: string;
  unitLabel: string;
  /** Accessible name of the field; the unit is appended to it. */
  label: string;
  /** The locale's decimal separator; the other one is typed as this. */
  decimalSeparator: "," | ".";
  /** Caption below the field; its presence is the Figma Invalid state. */
  error?: string;
  /** Invalid border without a caption, when the parent shows the reason itself. */
  invalid?: boolean;
  /** Id of the parent's text that describes the field. */
  describedBy?: string;
  disabled?: boolean;
  /** Refuses edits without the disabled look, when the parent fades the whole line. */
  locked?: boolean;
  onChange: (value: string) => void;
};

export function WeightInput({
  value,
  unitLabel,
  label,
  decimalSeparator,
  error,
  invalid,
  describedBy,
  disabled,
  locked,
  onChange,
}: WeightInputProps) {
  // The caption id is fixed so the description can repeat it; without `describedBy`, Mantine's own
  // error id is kept.
  const errorId = describedBy && `${describedBy}-error`;
  const attributes = describedByAttributes(Boolean(error) && errorId, describedBy);

  // Typing over a dropped character makes React rewrite the text and move the caret to the end;
  // it goes back after the kept characters.
  const type = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const typed = input.value;
    const kept = weightDraft(typed, decimalSeparator);
    if (kept !== typed) {
      const before = typed.slice(0, input.selectionStart ?? typed.length);
      const caret = weightDraft(before, decimalSeparator).length;
      requestAnimationFrame(() => {
        if (input.ownerDocument.activeElement === input) input.setSelectionRange(caret, caret);
      });
    }
    onChange(kept);
  };

  // A text input drops line breaks, which would join pasted rows into one number.
  const pasteOneRow = (event: ClipboardEvent<HTMLInputElement>) => {
    if (locked) return;
    const pasted = event.clipboardData.getData("text/plain");
    if (!/[\r\n]/.test(pasted)) return;
    event.preventDefault();
    // A trailing break (a copied cell or line) is not a second row; two rows are left out.
    const rows = pasted.split(/[\r\n]+/).filter((row) => row.trim());
    if (rows.length !== 1) return;
    const { selectionStart, selectionEnd } = event.currentTarget;
    const text =
      value.slice(0, selectionStart ?? value.length) +
      rows[0] +
      value.slice(selectionEnd ?? value.length);
    onChange(weightDraft(text, decimalSeparator));
  };

  return (
    <TextInput
      classNames={classes}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={`${label} (${unitLabel})`}
      attributes={attributes}
      value={value}
      error={error || invalid}
      errorProps={errorId ? { id: errorId } : undefined}
      disabled={disabled}
      readOnly={locked}
      rightSection={
        <span className={classes.unit} aria-hidden="true">
          {unitLabel}
        </span>
      }
      rightSectionWidth={32}
      rightSectionPointerEvents="none"
      onPaste={pasteOneRow}
      onChange={type}
    />
  );
}
