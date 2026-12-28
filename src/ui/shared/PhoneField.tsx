// A phone number in the Figma TextInput 3:171. The rules of typing one are in `usePhoneEntry`.
import { TextInput } from "@mantine/core";
import { useId } from "react";
import { describedByAttributes } from "./described-by";
import { ErrorText } from "./ErrorText";
import text from "./Text.module.css";
import { usePhoneEntry, type PhoneEntryOptions } from "./usePhoneEntry";

export type PhoneFieldProps = PhoneEntryOptions & {
  id?: string;
  name?: string;
  label: string;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  /** The form was sent without a number: says so before the field was ever left. */
  missing?: boolean;
  /** What to say about a number that is wrong or missing. */
  errors: { invalid: string; required: string };
};

export function PhoneField({
  id,
  name = "phone",
  label,
  placeholder,
  autoComplete = "tel-national",
  disabled,
  missing = false,
  errors,
  ...entry
}: PhoneFieldProps) {
  const errorId = useId();
  const { inputProps, problem: entryProblem } = usePhoneEntry(entry);
  const problem = entryProblem ?? (missing && !entry.state.value ? "required" : null);
  return (
    <div>
      <TextInput
        {...inputProps}
        id={id}
        name={name}
        label={label}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={entry.required}
        withAsterisk={false}
        disabled={disabled}
        error={problem !== null}
        attributes={describedByAttributes(problem !== null && errorId)}
      />
      {problem && (
        <div id={errorId} className={text.caption}>
          <ErrorText>{errors[problem]}</ErrorText>
        </div>
      )}
    </div>
  );
}
