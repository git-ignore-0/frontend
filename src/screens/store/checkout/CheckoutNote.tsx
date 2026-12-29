import { CHECKOUT_COPY } from "@/data/checkout-copy";
import {
  normalizeOrderNote,
  orderNoteLength,
  orderNoteTooLong,
  STORE_MAX_ORDER_NOTE_LENGTH,
} from "@/store/store-limits";
import type { Locale } from "@/types";
import { CheckoutCard } from "@/ui/commerce/checkout/CheckoutLayout";
import { OrderNoteField } from "@/ui/commerce/checkout/OrderNoteField";

type CheckoutNoteProps = {
  locale: Locale;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

/** One note for the whole order, sent with the checkout and never edited afterwards. */
export function CheckoutNote({ locale, value, disabled, onChange }: CheckoutNoteProps) {
  const copy = CHECKOUT_COPY[locale];
  return (
    <CheckoutCard title={copy.note}>
      <OrderNoteField
        label={copy.note}
        value={value}
        countText={`${orderNoteLength(normalizeOrderNote(value))}/${STORE_MAX_ORDER_NOTE_LENGTH}`}
        error={orderNoteTooLong(value) ? copy.noteTooLong : undefined}
        disabled={disabled}
        onChange={onChange}
      />
    </CheckoutCard>
  );
}
