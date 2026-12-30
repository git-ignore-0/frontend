import type { AccountTab } from "@/types";
import type { AccountNavIcon } from "@/ui/commerce/account/AccountNavigation";

/** The account pages in menu order, for the sidebar and the hub. */
export const ACCOUNT_NAV: ReadonlyArray<Readonly<{ id: AccountTab; icon: AccountNavIcon }>> = [
  { id: "orders", icon: "orders" },
  { id: "coins", icon: "coins" },
  { id: "profile", icon: "profile" },
  { id: "address", icon: "address" },
  { id: "csa", icon: "csa" },
  { id: "rewards", icon: "rewards" },
  { id: "redeem", icon: "redeem" },
  { id: "referrals", icon: "referral" },
];

export function accountPersistentTabs(
  current: ReadonlyArray<AccountTab>,
  active: AccountTab,
): ReadonlyArray<AccountTab> {
  return current.includes(active) ? current : [...current, active];
}
