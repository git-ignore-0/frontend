import type { Screen } from "@/types";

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
  "store",
  "product",
  "checkout",
  "account",
  "csa",
  "csa-round-selection",
  "csa-request",
  "order-detail",
  "order-share",
  "success",
]);

/** The AppShell props of a legacy screen: its own `main` stays the only one, in the old type. */
export function legacyShellProps(page: Screen): {
  contentAs?: "div";
  contentClassName?: string;
} {
  return LEGACY_TYPE_SCREENS.has(page)
    ? { contentAs: "div", contentClassName: "nfv-legacy-type" }
    : {};
}
