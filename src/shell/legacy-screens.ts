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
  "checkout",
  "account",
  "csa",
  "csa-round-selection",
  "csa-request",
  "order-detail",
  "order-share",
  "success",
]);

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
