"use client";

import { Button } from "@mantine/core";
import { accountCheckoutReturnTo } from "@/account/checkout-continuation";
import { siteAuthHref } from "@/auth/site-auth";
import { copyText } from "@/data/account-copy";
import { ORDER_LOOKUP_COPY } from "@/data/order-copy";
import { accountOrderHref } from "@/lib/account-navigation";
import { csaAccountHref } from "@/lib/csa-navigation";
import { OrderLookup } from "@/screens/account/OrderLookup";
import type { Locale } from "@/types";
import { OrderActions } from "@/ui/commerce/order/OrderDetail";
import { GuestCard } from "@/ui/commerce/order/OrderLookupForm";
import text from "@/ui/shared/Text.module.css";

/** The account page without a session: signing in, or looking up one order. */
export function AccountGuest({
  locale,
  csa,
  orderId,
  expired,
}: {
  locale: Locale;
  /** The visitor came for My CSA. */
  csa: boolean;
  /** The order of the address, which needs its owner to sign in. */
  orderId: string | null;
  expired: boolean;
}) {
  const copy = ORDER_LOOKUP_COPY[locale];
  const checkoutReturnTo =
    typeof window !== "undefined" ? accountCheckoutReturnTo(locale, window.location.search) : null;
  const returnTo = orderId
    ? accountOrderHref(locale, orderId, csa ? "csa" : undefined)
    : (checkoutReturnTo ?? (csa ? csaAccountHref(locale) : undefined));
  return (
    <OrderLookup key={orderId} restores={orderId}>
      <GuestCard title={copy.guestTitle}>
        {expired && <p role="status">{copyText(locale, "guestAccount.expired")}</p>}
        <p className={text.muted}>{csa ? copyText(locale, "guestAccount.csa") : copy.guestBody}</p>
        <OrderActions>
          <Button component="a" href={siteAuthHref("login", locale, returnTo)}>
            {copy.signIn}
          </Button>
          <Button component="a" variant="outline" href={siteAuthHref("register", locale, returnTo)}>
            {copy.register}
          </Button>
        </OrderActions>
      </GuestCard>
    </OrderLookup>
  );
}
