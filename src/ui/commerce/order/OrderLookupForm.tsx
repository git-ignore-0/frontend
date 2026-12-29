"use client";

// The page of a visitor without an account and its order lookup, Figma Orders · Lookup 230:8502.
import { Button, TextInput } from "@mantine/core";
import { useEffect, useRef, type FormEvent, type ReactNode, type Ref } from "react";
import type { EditablePhone } from "@/lib/phone-number";
import { ErrorText } from "../../shared/ErrorText";
import fields from "../../shared/Fields.module.css";
import { formattedInputProps } from "../../shared/formatted-input";
import { PageContainer } from "../../shared/PageContainer";
import { PhoneField, type PhoneFieldProps } from "../../shared/PhoneField";
import { TitledCard } from "../../shared/TitledCard";
import classes from "./OrderLookupForm.module.css";

export type GuestPageProps = {
  /** The page's `h1`. */
  title: string;
  rootRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

export function GuestPage({ title, rootRef, children }: GuestPageProps) {
  return (
    <PageContainer spacing="page">
      <div className={classes.page} ref={rootRef}>
        <h1 className={classes.title}>{title}</h1>
        {children}
      </div>
    </PageContainer>
  );
}

/** One card of the page. */
export function GuestCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <TitledCard title={title} level={2} className={classes.card}>
      {children}
    </TitledCard>
  );
}

/** The id of the order code field, for a screen that moves the focus to it. */
export const ORDER_REFERENCE_ID = "guestOrderReference";

export type OrderLookupFormProps = {
  reference: string;
  /** How an order code is written. */
  formatReference: (value: string) => string;
  phone: EditablePhone;
  /** Both fields can be sent. */
  ready: boolean;
  /** Sending: nothing can be changed. */
  busy: boolean;
  error?: string;
  labels: {
    reference: string;
    phone: string;
    phonePlaceholder: string;
    phoneErrors: PhoneFieldProps["errors"];
    submit: string;
    submitting: string;
  };
  formRef?: Ref<HTMLFormElement>;
  onReferenceChange: (value: string) => void;
  onPhoneChange: (value: EditablePhone) => void;
  onSubmit: () => void;
};

export function OrderLookupForm({
  reference,
  formatReference,
  phone,
  ready,
  busy,
  error,
  labels,
  formRef,
  onReferenceChange,
  onPhoneChange,
  onSubmit,
}: OrderLookupFormProps) {
  // What had the focus is disabled while sending, which drops the focus.
  const focused = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (busy) return;
    const element = focused.current;
    focused.current = null;
    if (element && document.activeElement === document.body) element.focus({ preventScroll: true });
  }, [busy]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    const active = document.activeElement as HTMLElement | null;
    focused.current = event.currentTarget.contains(active) ? active : null;
    onSubmit();
  }

  return (
    <form
      ref={formRef}
      className={`${classes.form} ${fields.closeLabels}`}
      noValidate
      onSubmit={submit}
    >
      <div className={fields.pair}>
        <TextInput
          id={ORDER_REFERENCE_ID}
          name="reference"
          label={labels.reference}
          required
          withAsterisk={false}
          maxLength={24}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={reference}
          disabled={busy}
          {...formattedInputProps(formatReference, onReferenceChange)}
        />
        <PhoneField
          id="guestOrderPhone"
          mode="historical-lookup"
          label={labels.phone}
          placeholder={labels.phonePlaceholder}
          errors={labels.phoneErrors}
          required
          state={phone}
          disabled={busy}
          onChange={onPhoneChange}
        />
      </div>
      <Button type="submit" fullWidth loading={busy} disabled={!ready}>
        {busy ? labels.submitting : labels.submit}
      </Button>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}
