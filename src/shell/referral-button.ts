import type { Locale, Screen } from "@/types";

const HIDDEN_PAGES: ReadonlySet<Screen> = new Set([
  "account",
  "checkout",
  "order-detail",
  "order-share",
  "csa-round-selection",
  "csa-request",
  "success",
]);

export const referralHref = (locale: Locale) => `/account/${locale}?tab=referrals`;

/** For signed-in customers, away from their account, the checkout and any open form. */
export function showsReferralButton({
  page,
  overlayOpen,
  authenticated,
}: {
  page: Screen;
  overlayOpen: boolean;
  authenticated: boolean;
}): boolean {
  return authenticated && !overlayOpen && !HIDDEN_PAGES.has(page);
}
