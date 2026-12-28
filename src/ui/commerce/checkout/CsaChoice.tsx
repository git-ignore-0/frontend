// Paying a product with CSA points, below its row: Figma Checkout 289:17305.
import { Checkbox } from "@mantine/core";
import classes from "./CsaChoice.module.css";

export type CsaChoiceProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  /** What the label says is not known yet: only its room is kept. */
  hidden?: boolean;
  onChange: (checked: boolean) => void;
};

export function CsaChoice({ label, checked, disabled, hidden, onChange }: CsaChoiceProps) {
  return (
    <Checkbox
      className={hidden ? classes.hidden : undefined}
      classNames={{ label: classes.label }}
      label={label}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}
