import type { StoreOrder } from "@/store/store-order-model";

/** Longer than opening the page of the order takes. */
const KEPT_MS = 60_000;

let kept: { order: StoreOrder; owner: string; at: number } | null = null;

/** Keeps the order Core just answered for its own page. `owner` is the subject, or "guest". */
export function rememberPlacedOrder(order: StoreOrder, owner: string) {
  kept = { order, owner, at: Date.now() };
}

/** The order `owner` has just placed, or `null` when `orderId` is not that one. */
export function placedOrder(orderId: string, owner: string): StoreOrder | null {
  return kept?.order.id === orderId && kept.owner === owner && Date.now() - kept.at < KEPT_MS
    ? kept.order
    : null;
}

/** Returns whether `order` was still kept, so that only its first page announces it. */
export function forgetPlacedOrder(order: StoreOrder) {
  if (kept?.order !== order) return false;
  kept = null;
  return true;
}
