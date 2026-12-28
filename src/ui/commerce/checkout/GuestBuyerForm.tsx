// The buyer without an account, Figma Checkout 289:16546 (Wide) and 289:16733 (Narrow).
import { TextInput } from "@mantine/core";
import type { Ref } from "react";
import type { EditablePhone } from "@/lib/phone-number";
import { ErrorText } from "../../shared/ErrorText";
import fields from "../../shared/Fields.module.css";
import { PhoneField, type PhoneFieldProps } from "../../shared/PhoneField";
import {
  AddressFields,
  type AddressFieldsProps,
  type AddressFormValue,
} from "../account/AddressFields";
import classes from "./GuestBuyerForm.module.css";

export type GuestBuyerValue = AddressFormValue & { name: string; phone: EditablePhone };

export type GuestBuyerFormProps = Omit<
  AddressFieldsProps,
  "value" | "labels" | "errors" | "onChange"
> & {
  value: GuestBuyerValue;
  labels: AddressFieldsProps["labels"] & {
    name: string;
    namePlaceholder: string;
    phone: string;
    phonePlaceholder: string;
  };
  nameMaxLength: number;
  /** The fields to mark as invalid; the phone field judges its own number. */
  errors?: Partial<Record<keyof AddressFormValue | "name", boolean>>;
  phoneErrors: PhoneFieldProps["errors"];
  /** The order was sent without a phone number. */
  phoneMissing: boolean;
  /** Why the order was not sent. */
  message?: string;
  rootRef?: Ref<HTMLDivElement>;
  onChange: (change: Partial<GuestBuyerValue>) => void;
};

export function GuestBuyerForm({
  value,
  labels,
  nameMaxLength,
  errors = {},
  phoneErrors,
  phoneMissing,
  message,
  rootRef,
  disabled,
  onChange,
  ...areas
}: GuestBuyerFormProps) {
  return (
    <div ref={rootRef} className={`${classes.root} ${fields.closeLabels}`}>
      <div className={`${fields.pair} ${classes.contact}`}>
        <TextInput
          name="name"
          label={labels.name}
          placeholder={labels.namePlaceholder}
          required
          withAsterisk={false}
          maxLength={nameMaxLength}
          autoComplete="name"
          value={value.name}
          disabled={disabled}
          error={errors.name}
          onChange={(event) => onChange({ name: event.currentTarget.value })}
        />
        <PhoneField
          label={labels.phone}
          placeholder={labels.phonePlaceholder}
          autoComplete="shipping tel-national"
          required
          state={value.phone}
          missing={phoneMissing}
          errors={phoneErrors}
          disabled={disabled}
          onChange={(phone) => onChange({ phone })}
        />
      </div>
      <AddressFields
        {...areas}
        value={value}
        labels={labels}
        errors={errors}
        disabled={disabled}
        onChange={onChange}
      />
      {message && <ErrorText>{message}</ErrorText>}
    </div>
  );
}
