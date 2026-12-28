"use client";

import { useEffect, useRef } from "react";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { STORE_COPY } from "@/data/store-copy";
import { CheckoutDelivery } from "@/screens/store/checkout/CheckoutDelivery";
import { AttemptLost, CheckoutMessage } from "@/screens/store/checkout/CheckoutMessage";
import { CheckoutNote } from "@/screens/store/checkout/CheckoutNote";
import { CheckoutProducts } from "@/screens/store/checkout/CheckoutProducts";
import { CheckoutSummary } from "@/screens/store/checkout/CheckoutSummary";
import { useCheckout, type Checkout as CheckoutState } from "@/store/use-checkout";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { CheckoutLayout } from "@/ui/commerce/checkout/CheckoutLayout";

/** What concerns the whole order. */
function OrderIssues({ checkout }: { checkout: CheckoutState }) {
  const { locale, buyAgainMode, sourceError } = checkout;
  const copy = CHECKOUT_COPY[locale];
  return (
    <>
      {checkout.intentError && <AttemptLost checkout={checkout} raised />}
      {buyAgainMode && sourceError && (
        <CheckoutIssue message={sourceError} raised>
          <IssueButton onClick={checkout.retrySource}>{copy.retry}</IssueButton>
          <IssueButton href={checkout.ordersHref}>{copy.orders}</IssueButton>
          <IssueButton href={checkout.storeHref}>{copy.explore}</IssueButton>
        </CheckoutIssue>
      )}
      {checkout.amountOutOfRange && !checkout.basketQuoteError && (
        <CheckoutIssue message={STORE_COPY[locale].amountOutOfRange} raised />
      )}
      {checkout.tooManyProducts && !buyAgainMode && (
        <CheckoutIssue message={copy.tooManyProducts} raised>
          <IssueButton onClick={checkout.openCart}>{copy.cart}</IssueButton>
        </CheckoutIssue>
      )}
    </>
  );
}

export function Checkout() {
  const checkout = useCheckout();
  const { locale, guestPresses } = checkout;

  // After a press with missing details, the first marked field gets the focus.
  const guestForm = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (guestPresses)
      guestForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [guestPresses]);

  if (checkout.screen.kind !== "ready") return <CheckoutMessage checkout={checkout} />;
  return (
    <CheckoutLayout
      title={CHECKOUT_COPY[locale].title}
      back={checkout.back}
      busy={checkout.updating}
      notice={<OrderIssues checkout={checkout} />}
      main={
        <>
          <CheckoutDelivery checkout={checkout} guestFormRef={guestForm} />
          <CheckoutProducts checkout={checkout} />
          <CheckoutNote
            locale={locale}
            value={checkout.orderNote}
            disabled={checkout.busy || checkout.intentError}
            onChange={checkout.setOrderNote}
          />
        </>
      }
      side={<CheckoutSummary checkout={checkout} />}
    />
  );
}
