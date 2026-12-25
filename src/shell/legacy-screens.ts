import type { AccountTab, Screen } from "@/types";

/**
 * Screens not yet rebuilt from `src/ui` keep the old body type and render their own `main`.
 * A screen leaves this list when it is refactored.
 */
export const LEGACY_TYPE_SCREENS: ReadonlySet<Screen> = new Set<Screen>([
  "home",
  "about",
  "workshops",
  "plants",
  "animals",
  "tracker",
  "testimonials",
  "checkout",
  "csa",
  "csa-round-selection",
  "csa-request",
  "order-detail",
  "order-share",
  "success",
]);

/**
 * Account tabs not yet rebuilt from `src/ui`. A tab leaves this list when it is refactored.
 */
export const LEGACY_ACCOUNT_TABS: ReadonlySet<AccountTab> = new Set<AccountTab>([
  "orders",
  "rewards",
  "redeem",
  "referrals",
  "csa",
]);

/** The classes of a legacy tab's pane. Old CSS also selects a tab by `account-tab-<tab>`. */
export function legacyAccountTabClass(tab: AccountTab): string | undefined {
  return LEGACY_ACCOUNT_TABS.has(tab) ? `nfv-legacy-type account-tab-${tab}` : undefined;
}

/**
 * The screen the shell is showing. A route's child is shown while the app is still on the route's
 * first page, and it may be another screen than that page: the product page renders under `store`.
 * `null` is a child that names no screen.
 */
export function shellScreen(
  screen: Screen,
  showChild: boolean,
  childScreen?: Screen,
): Screen | null {
  return showChild ? (childScreen ?? null) : screen;
}

/**
 * The AppShell props of a legacy screen: its own `main` stays the only one, in the old type.
 * A screen that is not named (`null`) is legacy.
 */
export function legacyShellProps(screen: Screen | null): {
  contentAs?: "div";
  contentClassName?: string;
} {
  return screen === null || LEGACY_TYPE_SCREENS.has(screen)
    ? { contentAs: "div", contentClassName: "nfv-legacy-type" }
    : {};
}
