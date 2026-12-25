// The referrer of the customer on the Referral tab (Figma 402:22731).
import { Button, TextInput } from "@mantine/core";
import { useId, type ChangeEvent, type FormEvent, type ReactNode, type Ref } from "react";
import { BlockHeading } from "../../shared/BlockHeading";
import { describedByAttributes } from "../../shared/described-by";
import { ErrorText } from "../../shared/ErrorText";
import text from "../../shared/Text.module.css";
import classes from "./ReferrerForm.module.css";

export type ReferrerSectionProps = {
  title: string;
  /** Lets a screen move the focus here when the form goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
};

/** The titled block around `ReferrerForm`, or what stands in its place. */
export function ReferrerSection({ title, titleRef, children }: ReferrerSectionProps) {
  return (
    <section className={classes.section}>
      <BlockHeading titleRef={titleRef}>{title}</BlockHeading>
      {children}
    </section>
  );
}

export type ReferrerFormProps = {
  value: string;
  /** How a code is written. Applied to what is typed, but never inside an IME composition. */
  format: (value: string) => string;
  /** The value is a whole code. */
  valid: boolean;
  /** Sending: the code cannot be changed. */
  busy?: boolean;
  error?: string;
  labels: { code: string; submit: string };
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

export function ReferrerForm({
  value,
  format,
  valid,
  busy,
  error,
  labels,
  inputRef,
  onChange,
  onSubmit,
}: ReferrerFormProps) {
  const errorId = useId();

  function write(input: HTMLInputElement) {
    const typed = input.value;
    const next = format(typed);
    if (next !== typed) {
      // Written here and not by the next render, which would move the caret to the end.
      const caret = format(typed.slice(0, input.selectionStart ?? typed.length)).length;
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    onChange(next);
  }
  function change({ currentTarget, nativeEvent }: ChangeEvent<HTMLInputElement>) {
    if ((nativeEvent as InputEvent).isComposing) onChange(currentTarget.value);
    else write(currentTarget);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !busy) onSubmit();
  }

  return (
    <form noValidate onSubmit={submit}>
      <div className={classes.row}>
        <TextInput
          ref={inputRef}
          className={classes.input}
          name="referrerCode"
          aria-label={labels.code}
          placeholder={labels.code}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={value}
          readOnly={busy}
          error={Boolean(error)}
          attributes={describedByAttributes(error && errorId)}
          onChange={change}
          onCompositionEnd={(event) => write(event.currentTarget)}
        />
        <Button type="submit" miw={112} loading={busy} disabled={!valid}>
          {labels.submit}
        </Button>
      </div>
      {error ? (
        <div id={errorId} className={`${classes.error} ${text.caption}`}>
          <ErrorText>{error}</ErrorText>
        </div>
      ) : null}
    </form>
  );
}
