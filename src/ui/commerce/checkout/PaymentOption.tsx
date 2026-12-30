// Paying part of an order with CSA points (Figma Checkout 289:17305) or with xu.
import { Checkbox } from "@mantine/core";
import classes from "./PaymentOption.module.css";

export type PaymentOptionProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  /** What the label says is not known yet: only its room is kept. */
  hidden?: boolean;
  onChange: (checked: boolean) => void;
};

export function PaymentOption({ label, checked, disabled, hidden, onChange }: PaymentOptionProps) {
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
