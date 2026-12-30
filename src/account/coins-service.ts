import type { CoinEntry, Coins, Paged } from "@/types";
import { accountApi, AccountApiError } from "./account-api.ts";
import { integer, pageFromCursor, pageItems, record, string } from "./api-payload.ts";
import { readPages } from "./read-pages.ts";

/** `kind` stays as Core sends it: a newer one is shown under a general name. */
function mapCoin(value: unknown): CoinEntry {
  const item = record(value);
  const amount = integer(item.amount, Number.MIN_SAFE_INTEGER);
  const order = record(item.order);
  if (amount === 0 || typeof item.by_shop !== "boolean") {
    throw new AccountApiError("invalid_response", 502);
  }
  return {
    id: string(item.id),
    date: string(item.created_at),
    kind: string(item.kind),
    amount,
    orderId: order.id === null ? null : string(order.id),
    orderCode: string(order.reference_code),
    byShop: item.by_shop,
  };
}

async function readPage(cursor?: string | null) {
  const payload = await accountApi(`coins?page=${pageFromCursor(cursor)}`);
  return { payload, balance: integer(record(payload.meta).balance) };
}

/** For paying: a history row that cannot be read must not stop an order. */
export async function getCoinBalance(): Promise<number> {
  return (await readPage()).balance;
}

export async function getCoinsPage({
  cursor,
}: {
  cursor?: string | null;
}): Promise<Paged<CoinEntry>> {
  return pageItems((await readPage(cursor)).payload, mapCoin);
}

/** The balance with the first page of its history, or as many pages as `shown` already has. */
export async function getCoins(shown?: Coins | null): Promise<Coins> {
  let balance = 0;
  const history = await readPages(async (cursor) => {
    const page = await readPage(cursor);
    balance = page.balance;
    return pageItems(page.payload, mapCoin);
  }, shown?.history.length);
  return {
    balance,
    history: history.items,
    pagination: { history: { nextCursor: history.nextCursor } },
  };
}
