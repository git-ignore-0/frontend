import { Button } from "@mantine/core";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { money } from "@/lib/format";
import { couponErrorMessage, VOUCHER_COPY } from "@/lib/voucher-copy";
import type { Checkout } from "@/store/use-checkout";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { CheckoutCard } from "@/ui/commerce/checkout/CheckoutLayout";
import { VoucherField } from "@/ui/commerce/checkout/VoucherField";
import { OrderRows, type OrderRow } from "@/ui/commerce/order/OrderDetail";
import { ErrorText } from "@/ui/shared/ErrorText";
import { LiveMessage } from "@/ui/shared/LiveMessage";
import text from "@/ui/shared/Text.module.css";

function summaryRows(checkout: Checkout): OrderRow[] {
  const { displayQuote, displayShipping, displayDiscount, displayTotal } = checkout;
  const copy = CHECKOUT_COPY[checkout.locale];
  const rows: OrderRow[] = [
    {
      label: copy.goods,
      value: checkout.pendingWeightEdit ? "—" : money(displayQuote.goodsValueVnd),
    },
  ];
  if (checkout.authenticated && displayQuote.quotaValueVnd > 0)
    rows.push({ label: copy.csaPaid, value: `−${money(displayQuote.quotaValueVnd)}` });
  if (displayDiscount > 0) rows.push({ label: copy.discount, value: `−${money(displayDiscount)}` });
  const companion = displayShipping !== null && checkout.freeCompanion;
  rows.push(
    {
      label: copy.shippingFee,
      value:
        displayShipping === null
          ? "—"
          : companion || displayShipping === 0
            ? copy.free
            : money(displayShipping),
      caption: companion ? copy.withCsaRound : undefined,
    },
    {
      label: copy.total,
      value: displayTotal === null ? "—" : money(displayTotal),
      kind: "total",
      divided: true,
    },
  );
  return rows;
}

/** What failed while the order was priced, right above the button it blocks. */
function QuoteIssues({ checkout }: { checkout: Checkout }) {
  const { locale, basketQuoteError } = checkout;
  const copy = CHECKOUT_COPY[locale];
  return (
    <>
      {checkout.requoteState === "error" && (
        <CheckoutIssue message={copy.loadFailed}>
          <IssueButton onClick={() => void checkout.refreshRequote()}>{copy.retry}</IssueButton>
        </CheckoutIssue>
      )}
      {checkout.loadError && checkout.authenticated && (
        <CheckoutIssue message={copy.loadFailed}>
          <IssueButton onClick={checkout.reloadAreas}>{copy.retry}</IssueButton>
        </CheckoutIssue>
      )}
      {checkout.shippingError && (
        <CheckoutIssue message={copy.loadFailed}>
          <IssueButton onClick={checkout.reloadShipping}>{copy.retry}</IssueButton>
        </CheckoutIssue>
      )}
      {checkout.quoteError && (
        <CheckoutIssue
          message={
            basketQuoteError ??
            (checkout.quoteErrorCode === "store_membership_frozen"
              ? copy.membershipFrozen
              : copy.quoteFailed)
          }
        >
          {basketQuoteError && !checkout.buyAgainMode ? (
            <IssueButton onClick={checkout.openCart}>{copy.cart}</IssueButton>
          ) : (
            <IssueButton onClick={checkout.retryQuote}>{copy.retry}</IssueButton>
          )}
        </CheckoutIssue>
      )}
      {checkout.error && <ErrorText>{checkout.error}</ErrorText>}
    </>
  );
}

export function CheckoutSummary({ checkout }: { checkout: Checkout }) {
  const { locale, authenticated, busy, code, delivery } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const voucher = VOUCHER_COPY[locale];
  return (
    <CheckoutCard
      title={copy.summary}
      action={
        <LiveMessage visible className={`${text.caption} ${text.muted}`}>
          {checkout.updating ? copy.updating : ""}
        </LiveMessage>
      }
    >
      <VoucherField
        value={authenticated ? code.draft : ""}
        labels={{
          field: copy.voucher,
          placeholder: copy.voucherPlaceholder,
          apply: voucher.apply,
          clear: voucher.remove,
        }}
        disabled={!authenticated || busy}
        loading={checkout.applying}
        canApply={checkout.canApplyCode}
        error={authenticated && code.error ? couponErrorMessage(code.error, locale) : undefined}
        signIn={
          checkout.voucherSignInHref
            ? { label: voucher.signIn, href: checkout.voucherSignInHref }
            : undefined
        }
        onChange={code.change}
        onClear={code.clear}
        onApply={() => code.apply(checkout.retryQuote)}
      />
      <OrderRows rows={summaryRows(checkout)} />
      <p className={text.muted}>{copy.payOnDelivery}</p>
      <QuoteIssues checkout={checkout} />
      {checkout.requote && (
        <Button
          fullWidth
          variant="outline"
          disabled={!checkout.canAcceptQuote}
          onClick={checkout.acceptQuote}
        >
          {copy.acceptQuote}
        </Button>
      )}
      {checkout.addressForm && <p className={text.muted}>{copy.addressUnsaved}</p>}
      <Button
        fullWidth
        loading={busy || delivery.quoteLoading}
        disabled={checkout.confirmDisabled}
        onClick={() => checkout.confirm()}
      >
        {copy.confirm}
      </Button>
    </CheckoutCard>
  );
}
