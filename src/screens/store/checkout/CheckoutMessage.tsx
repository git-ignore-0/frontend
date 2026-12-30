import { Button, Group, Stack } from "@mantine/core";
import type { ReactNode } from "react";
import { siteLogoutHref } from "@/auth/site-auth";
import { CHECKOUT_CONTINUATION_COPY } from "@/data/checkout-continuation-copy";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { money } from "@/lib/format";
import { coinRows } from "@/screens/store/checkout/CheckoutSummary";
import { deliveryDateLabel } from "@/store/store-delivery";
import type { Checkout } from "@/store/use-checkout";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { CheckoutCard, CheckoutPage } from "@/ui/commerce/checkout/CheckoutLayout";
import { OrderRows } from "@/ui/commerce/order/OrderDetail";
import { DataState, type DataStateProps } from "@/ui/shared/DataState";

/** An earlier attempt could not be read back, so nothing may be ordered until it is checked. */
export function AttemptLost({ checkout, raised }: { checkout: Checkout; raised?: boolean }) {
  const { locale } = checkout;
  const copy = CHECKOUT_COPY[locale];
  return (
    <CheckoutIssue message={copy.attemptLost} raised={raised}>
      <IssueButton onClick={checkout.retryIntent}>{copy.retry}</IssueButton>
      <IssueButton href={checkout.ordersHref}>{copy.checkOrders}</IssueButton>
      <IssueButton href="#site-contact">{copy.contactStore}</IssueButton>
      <IssueButton href={checkout.storeHref}>{copy.explore}</IssueButton>
    </CheckoutIssue>
  );
}

/** Everything the checkout shows in place of the order form. */
export function CheckoutMessage({ checkout }: { checkout: Checkout }) {
  const { locale, screen, busy, recoveryPayment: sent } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const resume = CHECKOUT_CONTINUATION_COPY[locale];

  // The button stands below the message, because an error in DataState only draws a retry icon.
  const message = (state: DataStateProps, action: ReactNode) => (
    <Stack gap="lg">
      <DataState {...state} />
      <Group justify="center">{action}</Group>
    </Stack>
  );

  function content() {
    switch (screen.kind) {
      case "authError":
        return (
          <DataState
            state="error"
            title={copy.sessionError}
            description={copy.tryAgain}
            actionLabel={copy.retry}
            onAction={() => void checkout.auth.refresh()}
          />
        );
      case "guestOrderPending":
        return message(
          {
            state: "error",
            title: copy.guestOrderPending,
            description: copy.guestOrderPendingBody,
          },
          <form method="post" action={siteLogoutHref(locale)}>
            <input
              type="hidden"
              name="sessionBinding"
              value={checkout.auth.session?.binding ?? ""}
            />
            <Button type="submit">{copy.signOut}</Button>
          </form>,
        );
      case "signIn":
        return message(
          {
            state: "error",
            title: screen.reason === "submittedOrder" ? copy.signInSubmitted : copy.signInExpired,
            description:
              screen.reason === "submittedOrder"
                ? copy.signInSubmittedBody
                : copy.signInExpiredBody,
          },
          <Button component="a" href={checkout.signInHref}>
            {copy.signIn}
          </Button>,
        );
      case "resumeProblem":
        return message(
          {
            state: "error",
            title: copy.resumeProblem,
            description: checkout.error || resume.expired,
          },
          <Button onClick={checkout.restart}>{resume.restart}</Button>,
        );
      case "emptyCart":
        return message(
          { state: "empty", title: copy.empty, description: copy.emptyBody },
          <Button onClick={checkout.goToStore}>{copy.explore}</Button>,
        );
      case "buyAgainMissing":
        return message(
          { state: "empty", title: copy.buyAgainEnded, description: copy.buyAgainEndedBody },
          <Button onClick={checkout.goToOrders}>{copy.orders}</Button>,
        );
      case "recovering":
        return (
          <CheckoutCard title={copy.recoverTitle}>
            {checkout.intentError && <AttemptLost checkout={checkout} />}
            <p>{copy.recoverBody}</p>
            <OrderRows
              rows={[
                { label: copy.deliveryDate, value: deliveryDateLabel(checkout.recoveryDate) },
                {
                  label: copy.total,
                  value: sent ? money(sent.totalVnd) : "—",
                  kind: "total",
                  divided: true,
                },
                ...coinRows(sent?.totalVnd ?? null, sent?.coins ?? 0, locale),
              ]}
            />
            <Button
              fullWidth
              loading={busy}
              disabled={busy || checkout.intentError || checkout.intentPending}
              onClick={() => checkout.submit()}
            >
              {copy.recoverAction}
            </Button>
          </CheckoutCard>
        );
      default:
        return <DataState state="loading" title={copy.loading} />;
    }
  }

  return (
    <CheckoutPage title={copy.title} back={checkout.back}>
      {content()}
    </CheckoutPage>
  );
}
