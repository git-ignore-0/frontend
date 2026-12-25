"use client";

import { accountCheckoutReturnTo } from "@/account/checkout-continuation";
import { GuestAuthActions } from "@/components/auth/GuestAuthActions";
import { Icon } from "@/components/UI";
import { copyText } from "@/data/account-copy";
import { csaAccountHref } from "@/lib/csa-navigation";
import { GuestOrderLookup } from "@/screens/AccountOrders";
import type { Locale } from "@/types";

/** The account page without a session: signing in, or looking up one order. Still in the old UI. */
export function AccountGuest({
  locale,
  csa,
  expired,
}: {
  locale: Locale;
  /** The visitor came for My CSA. */
  csa: boolean;
  expired: boolean;
}) {
  const checkoutReturnTo =
    typeof window !== "undefined" ? accountCheckoutReturnTo(locale, window.location.search) : null;
  const returnTo = checkoutReturnTo ?? (csa ? csaAccountHref(locale) : undefined);
  // `main-content` sets the size of the text inside the old type, so it needs its own element.
  return (
    <div className="nfv-legacy-type">
      <div className="main-content">
        <GuestOrderLookup>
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
      </div>
    </div>
  );
}
