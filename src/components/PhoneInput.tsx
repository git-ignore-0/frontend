"use client";

import { useId } from "react";
import { FormInput } from "@/components/UI";
import { PHONE_ERROR_COPY } from "@/data/phone-copy";
import type { Locale } from "@/types";
import { usePhoneEntry, type PhoneEntryOptions } from "@/ui/shared/usePhoneEntry";

type PhoneInputProps = PhoneEntryOptions & {
  locale: Locale;
  disabled?: boolean;
  name?: string;
  autoComplete?: string;
  error?: string;
  id?: string;
};

/** The phone field of the old UI. New screens use `PhoneField` of `src/ui`. */
export function PhoneInput({
  locale,
  disabled = false,
  name = "phone",
  autoComplete = "tel-national",
  error,
  id,
  ...entry
}: PhoneInputProps) {
  const feedbackId = useId();
  const { inputProps, problem } = usePhoneEntry(entry);
  const copy = PHONE_ERROR_COPY[locale];
  const feedback =
    problem === "invalid" ? copy.invalid : error || (problem ? copy.required : undefined);
  return (
    <>
      <FormInput
        {...inputProps}
        id={id}
        name={name}
        placeholder="0912345678"
        required={entry.required ?? false}
        disabled={disabled}
        autoComplete={autoComplete}
        aria-invalid={!!feedback}
        aria-describedby={feedback ? feedbackId : undefined}
      />
      {feedback && (
        <span id={feedbackId} className="help-error" role="alert">
          {feedback}
        </span>
      )}
    </>
  );
}
