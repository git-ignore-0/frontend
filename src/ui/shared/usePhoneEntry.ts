import {
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
} from "react";
import {
  isEditablePhoneValid,
  MAX_EDITABLE_PHONE_DIGITS,
  sanitizeEditablePhoneDigits,
  type EditablePhone,
  type PhoneInputMode,
} from "@/lib/phone-number";

type Selection = { start: number; end: number };

function selection(input: HTMLInputElement): Selection {
  return {
    start: input.selectionStart ?? input.value.length,
    end: input.selectionEnd ?? input.value.length,
  };
}

function setDisplay(input: HTMLInputElement, value: string, { start, end }: Selection) {
  if (input.value !== value) input.value = value;
  input.setSelectionRange(start, end);
}

export type PhoneEntryOptions = {
  state: EditablePhone;
  onChange: (next: EditablePhone) => void;
  mode?: PhoneInputMode;
  required?: boolean;
};

/**
 * How a phone number is typed, pasted and composed: digits only, never cut short in silence.
 * The submitting form must also validate `state`.
 */
export function usePhoneEntry({
  state,
  onChange,
  mode = "mobile",
  required = false,
}: PhoneEntryOptions) {
  const [showRequired, setShowRequired] = useState(false);
  const composition = useRef<{ selection: Selection; previous: EditablePhone } | null>(null);
  // Old browser drafts may predate the common input. Do not render their non-digits
  // or silently promote the raw parent value into an accepted new entry.
  const displayValue = sanitizeEditablePhoneDigits(state.value);
  const maxDigits = mode === "historical-lookup" ? 11 : MAX_EDITABLE_PHONE_DIGITS;
  const invalid =
    state.entry === "rejected" ||
    (state.entry === "ready" && !!state.value && !isEditablePhoneValid(state, false, mode));
  const problem: "invalid" | "required" | null = invalid
    ? "invalid"
    : required && showRequired && !state.value
      ? "required"
      : null;

  function emit(value: string, entry: EditablePhone["entry"]) {
    if (value !== state.value || entry !== state.entry) onChange({ value, entry });
  }

  function applyReplacement(input: HTMLInputElement, text: string, range: Selection) {
    const digits = sanitizeEditablePhoneDigits(text);
    const prefix = displayValue.slice(0, range.start);
    const suffix = displayValue.slice(range.end);
    const candidate = prefix + digits + suffix;
    if (!digits || candidate.length > maxDigits) {
      setDisplay(input, displayValue, range);
      emit(displayValue, "rejected");
      return;
    }
    const caret = prefix.length + digits.length;
    setDisplay(input, candidate, { start: caret, end: caret });
    setShowRequired(false);
    emit(candidate, "ready");
  }

  const inputProps = {
    type: "tel",
    inputMode: "numeric",
    value: displayValue,
    onBlur() {
      if (state.entry === "composing") {
        composition.current = null;
        emit(displayValue, "rejected");
      }
      setShowRequired(!state.value);
    },
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      if (state.entry === "composing" && composition.current) {
        setDisplay(input, displayValue, composition.current.selection);
        return;
      }
      const raw = input.value;
      const candidate = sanitizeEditablePhoneDigits(raw);
      const { start, end } = selection(input);
      const inserted =
        typeof InputEvent !== "undefined" && event.nativeEvent instanceof InputEvent
          ? event.nativeEvent.data
          : null;
      if (candidate.length > maxDigits || (raw && !candidate)) {
        const caret = Math.max(0, start - (inserted?.length ?? 0));
        setDisplay(input, displayValue, { start: caret, end: caret });
        emit(displayValue, "rejected");
        return;
      }
      if (raw !== candidate)
        setDisplay(input, candidate, {
          start: sanitizeEditablePhoneDigits(raw.slice(0, start)).length,
          end: sanitizeEditablePhoneDigits(raw.slice(0, end)).length,
        });
      // A stray non-digit cannot restore a previously rejected valid-looking value.
      if (
        state.entry === "rejected" &&
        raw !== candidate &&
        candidate === displayValue &&
        (!inserted || !sanitizeEditablePhoneDigits(inserted))
      )
        return;
      if (candidate) setShowRequired(false);
      emit(candidate, "ready");
    },
    onPaste(event: ClipboardEvent<HTMLInputElement>) {
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");
      if (text && state.entry !== "composing")
        applyReplacement(event.currentTarget, text, selection(event.currentTarget));
    },
    onCompositionStart(event: CompositionEvent<HTMLInputElement>) {
      if (state.entry === "composing") return;
      composition.current = { selection: selection(event.currentTarget), previous: state };
      onChange({ ...state, entry: "composing" });
    },
    onCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
      const edit = composition.current;
      composition.current = null;
      if (!edit || state.entry !== "composing") return;
      if (event.data) applyReplacement(event.currentTarget, event.data, edit.selection);
      else {
        setDisplay(event.currentTarget, displayValue, edit.selection);
        onChange(edit.previous);
      }
    },
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      if (event.key !== "Enter") return;
      if (event.nativeEvent.isComposing || event.keyCode === 229 || state.entry === "composing") {
        event.preventDefault();
        return;
      }
      if (!isEditablePhoneValid(state, required, mode)) {
        event.preventDefault();
        setShowRequired(!state.value);
      }
    },
  } as const;

  return { inputProps, problem };
}
