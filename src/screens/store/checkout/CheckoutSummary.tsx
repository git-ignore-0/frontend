import { Button } from "@mantine/core";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { formatXu, money } from "@/lib/format";
import { couponErrorMessage, VOUCHER_COPY } from "@/lib/voucher-copy";
import { PAID_WITH_COINS } from "@/store/store-order-presentation";
import type { Checkout } from "@/store/use-checkout";
import type { Locale } from "@/types";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { CheckoutCard } from "@/ui/commerce/checkout/CheckoutLayout";
import { PaymentOption } from "@/ui/commerce/checkout/PaymentOption";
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

/** The xu taken off the total and what is then left to pay, if anything. */
export function coinRows(totalVnd: number | null, coins: number, locale: Locale): OrderRow[] {
  const copy = CHECKOUT_COPY[locale];
  if (coins === 0) return [];
  const rows: OrderRow[] = [
    { label: copy.coinsUsed, value: totalVnd === null ? "—" : `−${formatXu(coins, locale)}` },
  ];
  if (coins !== totalVnd)
    rows.push({
      label: ORDER_DETAIL_COPY[locale].amountDue,
      value: totalVnd === null ? "—" : money(totalVnd - coins),
      kind: "total",
    });
  return rows;
}

/** Paying with xu, offered to who has some. */
function CoinPayment({ checkout }: { checkout: Checkout }) {
  const { locale, displayTotal, coinsUsable, useCoins } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const covered = useCoins && coinsUsable > 0 && coinsUsable === displayTotal;
  return (
    <>
      {coinsUsable > 0 && (
        <PaymentOption
          label={copy.useCoins.replace("{xu}", formatXu(coinsUsable, locale))}
          checked={useCoins}
          disabled={checkout.busy || checkout.requoteState === "loading"}
          onChange={checkout.setUseCoins}
        />
      )}
      {coinsUsable > 0 && useCoins && (
        <OrderRows rows={coinRows(displayTotal, coinsUsable, locale)} />
      )}
      <p className={text.muted}>{covered ? PAID_WITH_COINS[locale] : copy.payOnDelivery}</p>
    </>
  );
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
      <CoinPayment checkout={checkout} />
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
