import type { ChangeEvent, CompositionEvent } from "react";

/**
 * The handlers of an input that rewrites what is typed, such as a code in capitals. It never
 * rewrites inside an IME composition, and keeps the caret where the customer types.
 */
export function formattedInputProps(
  format: (value: string) => string,
  onChange: (value: string) => void,
) {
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
  return {
    onChange({ currentTarget, nativeEvent }: ChangeEvent<HTMLInputElement>) {
      if ((nativeEvent as InputEvent).isComposing) onChange(currentTarget.value);
      else write(currentTarget);
    },
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => write(event.currentTarget),
  };
}
