// The discount code of an order. Not in Figma: drawn from the TextInput 3:171 and the outline Button.
import { Button, CloseButton, TextInput } from "@mantine/core";
import { useId, type KeyboardEvent } from "react";
import { describedByAttributes } from "../../shared/described-by";
import { ErrorText } from "../../shared/ErrorText";
import { formattedInputProps } from "../../shared/formatted-input";
import { CloseIcon } from "../../shared/icons";
import text from "../../shared/Text.module.css";
import classes from "./VoucherField.module.css";

export type VoucherFieldProps = {
  value: string;
  labels: { field: string; placeholder: string; apply: string; clear: string };
  disabled?: boolean;
  /** The code is being checked. */
  loading?: boolean;
  /** The order is ready for a code. */
  canApply: boolean;
  error?: string;
  /** For a customer who must sign in first. */
  signIn?: { label: string; href: string };
  onChange: (value: string) => void;
  onClear: () => void;
  onApply: () => void;
};

const inCapitals = (value: string) => value.toUpperCase();

export function VoucherField({
  value,
  labels,
  disabled = false,
  loading = false,
  canApply,
  error,
  signIn,
  onChange,
  onClear,
  onApply,
}: VoucherFieldProps) {
  const errorId = useId();
  const blocked = disabled || loading || !canApply || !value.trim();

  // The field may stand in a form, which Enter would send.
  function applyOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!blocked) onApply();
  }

  return (
    <div className={classes.root}>
      <div className={classes.row}>
        <TextInput
          className={classes.input}
          aria-label={labels.field}
          placeholder={labels.placeholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={64}
          value={value}
          disabled={disabled}
          error={Boolean(error)}
          attributes={describedByAttributes(error && errorId)}
          onKeyDown={applyOnEnter}
          {...formattedInputProps(inCapitals, onChange)}
          rightSection={
            value && (
              <CloseButton
                size="sm"
                icon={<CloseIcon />}
                aria-label={labels.clear}
                disabled={disabled}
                onClick={onClear}
              />
            )
          }
        />
        <Button
          type="button"
          variant="outline"
          loading={loading}
          disabled={blocked}
          onClick={onApply}
        >
          {labels.apply}
        </Button>
      </div>
      {error && (
        <div id={errorId} className={text.caption}>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      {signIn && (
        <a className={`${classes.link} ${text.caption}`} href={signIn.href}>
          {signIn.label}
        </a>
      )}
    </div>
  );
}
