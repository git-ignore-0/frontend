// Figma "Shipping address form" (149:5295 Wide, 149:5419 Narrow).
import { Button } from "@mantine/core";
import type { FormEvent } from "react";
import card from "../../shared/Card.module.css";
import { ErrorText } from "../../shared/ErrorText";
import fields from "../../shared/Fields.module.css";
import { AddressFields, type AddressFieldsProps } from "./AddressFields";
import classes from "./AddressForm.module.css";

export type AddressFormProps = Omit<AddressFieldsProps, "disabled" | "labels"> & {
  labels: AddressFieldsProps["labels"] & { save: string; cancel: string };
  /** Inside a card of the parent, without its own. */
  bare?: boolean;
  /** Saving: nothing can be changed. */
  busy?: boolean;
  canSave: boolean;
  /** Why the address was not saved. */
  message?: string;
  onSubmit: () => void;
  /** Left out when the form cannot be left without saving. */
  onCancel?: () => void;
};

export function AddressForm({
  value,
  labels,
  bare = false,
  areasLoading = false,
  areasError = false,
  busy = false,
  canSave,
  message,
  onSubmit,
  onCancel,
  ...fieldProps
}: AddressFormProps) {
  const locked = busy || areasLoading || areasError;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (canSave && !locked) onSubmit();
  }
  return (
    <form
      className={`${bare ? classes.bare : `${card.card} ${card.large}`} ${fields.closeLabels}`}
      noValidate
      onSubmit={submit}
    >
      <AddressFields
        {...fieldProps}
        value={value}
        labels={labels}
        areasLoading={areasLoading}
        areasError={areasError}
        disabled={busy}
      />
      {message && <ErrorText>{message}</ErrorText>}
      <div className={classes.actions}>
        {onCancel && (
          <Button variant="outline" miw={100} disabled={busy} onClick={onCancel}>
            {labels.cancel}
          </Button>
        )}
        <Button type="submit" miw={132} loading={busy} disabled={!canSave || locked}>
          {labels.save}
        </Button>
      </div>
    </form>
  );
}
