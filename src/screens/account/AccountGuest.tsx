"use client";

import { accountCheckoutReturnTo } from "@/account/checkout-continuation";
import { GuestAuthActions } from "@/components/auth/GuestAuthActions";
import { Icon } from "@/components/UI";
import { copyText } from "@/data/account-copy";
import { accountOrderHref } from "@/lib/account-navigation";
import { csaAccountHref } from "@/lib/csa-navigation";
import { GuestOrderLookup } from "@/screens/AccountOrders";
import type { Locale } from "@/types";

/** The account page without a session: signing in, or looking up one order. Still in the old UI. */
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
  const checkoutReturnTo =
    typeof window !== "undefined" ? accountCheckoutReturnTo(locale, window.location.search) : null;
  const returnTo = orderId
    ? accountOrderHref(locale, orderId, csa ? "csa" : undefined)
    : (checkoutReturnTo ?? (csa ? csaAccountHref(locale) : undefined));
  return (
    <GuestOrderLookup key={orderId} restores={orderId}>
      <section className="guest-account-access">
        <div className="nfv-auth-mark">
          <Icon name="user" size={23} />
        </div>
        <h1>{copyText(locale, "account.title")}</h1>
        {expired && <p role="status">{copyText(locale, "guestAccount.expired")}</p>}
        <p className="nfv-auth-intro">
          {copyText(locale, csa ? "guestAccount.csa" : "guestAccount.intro")}
        </p>
        <GuestAuthActions locale={locale} returnTo={returnTo} />
      </section>
    </GuestOrderLookup>
  );
}
