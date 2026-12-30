// The account's "Xu của tôi" tab: coins from returns, spent on later orders.
import type { CoinEntry, Locale } from "@/types";

type CoinsCopy = {
  balanceLabel: string;
  /** Beside the number, with what it is worth in money. */
  unit: (worth: string) => string;
  historyTitle: string;
  emptyTitle: string;
  emptyBody: string;
  kinds: ReadonlyMap<string, (order: string) => string>;
  unknownKind: (order: string) => string;
  byShop: string;
};

const COINS_COPY: Record<Locale, CoinsCopy> = {
  vi: {
    balanceLabel: "Xu hiện có",
    unit: (worth) => `xu (= ${worth})`,
    historyTitle: "Lịch sử xu",
    emptyTitle: "Bạn chưa có xu",
    emptyBody: "Khi shop duyệt trả hàng, xu sẽ vào đây.",
    kinds: new Map([
      ["return_refund", (order) => `Hoàn xu trả hàng, đơn ${order}`],
      ["order_payment", (order) => `Dùng cho đơn ${order}`],
      ["order_release", (order) => `Trả lại xu của đơn ${order}`],
    ]),
    unknownKind: (order) => `Thay đổi xu, đơn ${order}`,
    byShop: "(shop tạo hộ)",
  },
  en: {
    balanceLabel: "Available xu",
    unit: (worth) => `xu (= ${worth})`,
    historyTitle: "Xu history",
    emptyTitle: "No xu yet",
    emptyBody: "When the shop accepts a return, your xu appear here.",
    kinds: new Map([
      ["return_refund", (order) => `Refund for a return, order ${order}`],
      ["order_payment", (order) => `Used for order ${order}`],
      ["order_release", (order) => `Returned from order ${order}`],
    ]),
    unknownKind: (order) => `Xu change, order ${order}`,
    byShop: "(placed by the shop)",
  },
};

export const coinsCopy = (locale: Locale): CoinsCopy => COINS_COPY[locale];

/** What a change of the balance was for. Core may send a kind this web app does not know yet. */
export function coinEntryTitle(
  entry: Pick<CoinEntry, "kind" | "orderCode" | "byShop">,
  locale: Locale,
): string {
  const copy = COINS_COPY[locale];
  const title = (copy.kinds.get(entry.kind) ?? copy.unknownKind)(entry.orderCode);
  return entry.byShop ? `${title} ${copy.byShop}` : title;
}
